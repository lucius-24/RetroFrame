//! Real-time audio spectrum capture for the music visualizer.
//!
//! On Windows, CPAL's WASAPI backend can build an input stream from the
//! default output device, which enables loopback capture. Microphone mode uses
//! the default input device. Audio is downmixed to mono and transformed into
//! 64 logarithmic frequency bands before crossing the Tauri IPC boundary.

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{SampleFormat, Stream, StreamConfig, SupportedStreamConfig};
use rustfft::num_complex::Complex32;
use rustfft::{Fft, FftPlanner};
use serde::Serialize;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::time::Duration;

const BAND_COUNT: usize = 64;
const FFT_SIZE: usize = 2048;
const HOP_SIZE: usize = 1024;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum AudioSource {
    System,
    Microphone,
}

impl AudioSource {
    fn parse(value: &str) -> Result<Self, String> {
        match value {
            "system" => Ok(Self::System),
            "microphone" => Ok(Self::Microphone),
            _ => Err(format!("不支持的音频源: {value}")),
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Self::System => "system",
            Self::Microphone => "microphone",
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioSpectrumFrame {
    pub bands: Vec<f32>,
    pub level: f32,
    pub source: String,
    pub device_name: String,
    pub status: String,
    pub error: Option<String>,
}

impl Default for AudioSpectrumFrame {
    fn default() -> Self {
        Self {
            bands: vec![0.0; BAND_COUNT],
            level: 0.0,
            source: "system".into(),
            device_name: String::new(),
            status: "idle".into(),
            error: None,
        }
    }
}

pub struct AudioSpectrumState {
    frame: Arc<RwLock<AudioSpectrumFrame>>,
    generation: Arc<AtomicU64>,
    consumers: AtomicUsize,
    source: Mutex<Option<AudioSource>>,
}

impl Default for AudioSpectrumState {
    fn default() -> Self {
        Self {
            frame: Arc::new(RwLock::new(AudioSpectrumFrame::default())),
            generation: Arc::new(AtomicU64::new(0)),
            consumers: AtomicUsize::new(0),
            source: Mutex::new(None),
        }
    }
}

impl AudioSpectrumState {
    pub fn snapshot(&self) -> AudioSpectrumFrame {
        self.frame
            .read()
            .unwrap_or_else(|error| error.into_inner())
            .clone()
    }

    pub fn start(&self, requested_source: &str) -> Result<AudioSpectrumFrame, String> {
        let source = AudioSource::parse(requested_source)?;
        let mut current = self
            .source
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        // Source changes and reference-count changes share this mutex so a
        // final release cannot cancel a concurrently starting consumer.
        self.consumers.fetch_add(1, Ordering::SeqCst);
        let snapshot = self.snapshot();
        if *current == Some(source) && snapshot.status != "error" {
            return Ok(snapshot);
        }

        *current = Some(source);
        let token = self.generation.fetch_add(1, Ordering::SeqCst) + 1;
        update_frame(&self.frame, |frame| {
            frame.bands.fill(0.0);
            frame.level = 0.0;
            frame.source = source.as_str().into();
            frame.device_name.clear();
            frame.status = "starting".into();
            frame.error = None;
        });
        // Do not hold the source mutex while spawning or rolling back. A
        // spawn failure releases the consumer and needs to acquire it again.
        drop(current);

        let frame = Arc::clone(&self.frame);
        let generation = Arc::clone(&self.generation);
        std::thread::Builder::new()
            .name(format!("audio-spectrum-{}", source.as_str()))
            .spawn(move || {
                if let Err(error) =
                    run_capture(source, token, Arc::clone(&generation), Arc::clone(&frame))
                {
                    if generation.load(Ordering::SeqCst) == token {
                        update_frame(&frame, |current| {
                            current.bands.fill(0.0);
                            current.level = 0.0;
                            current.status = "error".into();
                            current.error = Some(error.clone());
                        });
                    }
                }
            })
            .map_err(|error| {
                self.release();
                format!("无法启动音频采集线程: {error}")
            })?;

        Ok(self.snapshot())
    }

    /// Release one frontend consumer. The shared stream remains alive while
    /// another scene, preview, or standalone widget still uses it.
    pub fn release(&self) -> AudioSpectrumFrame {
        let mut current_source = self
            .source
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let previous = self
            .consumers
            .fetch_update(Ordering::SeqCst, Ordering::SeqCst, |count| {
                Some(count.saturating_sub(1))
            })
            .unwrap_or(0);
        if previous == 1 {
            self.generation.fetch_add(1, Ordering::SeqCst);
            *current_source = None;
            update_frame(&self.frame, |frame| {
                frame.bands.fill(0.0);
                frame.level = 0.0;
                frame.device_name.clear();
                frame.status = "idle".into();
                frame.error = None;
            });
        }
        drop(current_source);
        self.snapshot()
    }
}

fn update_frame(
    frame: &Arc<RwLock<AudioSpectrumFrame>>,
    update: impl FnOnce(&mut AudioSpectrumFrame),
) {
    let mut current = frame.write().unwrap_or_else(|error| error.into_inner());
    update(&mut current);
}

fn run_capture(
    source: AudioSource,
    token: u64,
    generation: Arc<AtomicU64>,
    frame: Arc<RwLock<AudioSpectrumFrame>>,
) -> Result<(), String> {
    let host = cpal::default_host();
    let device = match source {
        AudioSource::System => host.default_output_device().ok_or("未找到默认扬声器设备")?,
        AudioSource::Microphone => host.default_input_device().ok_or("未找到默认麦克风设备")?,
    };
    let supported = match source {
        AudioSource::System => device
            .default_output_config()
            .map_err(|error| format!("无法读取扬声器格式: {error}"))?,
        AudioSource::Microphone => device
            .default_input_config()
            .map_err(|error| format!("无法读取麦克风格式: {error}"))?,
    };
    let device_name = device
        .description()
        .map(|description| description.name().to_string())
        .unwrap_or_else(|_| "默认音频设备".into());
    let config: StreamConfig = supported.clone().into();
    let channels = usize::from(config.channels.max(1));
    let sample_rate = config.sample_rate;
    let analyzer = SpectrumAnalyzer::new(sample_rate, channels, Arc::clone(&frame));
    let error_frame = Arc::clone(&frame);
    let error_generation = Arc::clone(&generation);
    let error_callback = move |error| {
        if error_generation.load(Ordering::SeqCst) == token {
            update_frame(&error_frame, |current| {
                current.status = "error".into();
                current.error = Some(format!("音频流中断: {error}"));
            });
        }
    };

    let stream = build_stream(&device, &config, supported, analyzer, error_callback)?;
    stream
        .play()
        .map_err(|error| format!("无法启动音频流: {error}"))?;
    update_frame(&frame, |current| {
        current.source = source.as_str().into();
        current.device_name = device_name;
        current.status = "active".into();
        current.error = None;
    });

    while generation.load(Ordering::SeqCst) == token {
        std::thread::sleep(Duration::from_millis(200));
    }
    drop(stream);
    Ok(())
}

fn build_stream(
    device: &cpal::Device,
    config: &StreamConfig,
    supported: SupportedStreamConfig,
    analyzer: SpectrumAnalyzer,
    error_callback: impl FnMut(cpal::StreamError) + Send + 'static,
) -> Result<Stream, String> {
    let sample_format = supported.sample_format();
    match sample_format {
        SampleFormat::F32 => {
            let mut analyzer = analyzer;
            device.build_input_stream(
                config,
                move |data: &[f32], _| analyzer.push_f32(data),
                error_callback,
                None,
            )
        }
        SampleFormat::I16 => {
            let mut analyzer = analyzer;
            device.build_input_stream(
                config,
                move |data: &[i16], _| analyzer.push_i16(data),
                error_callback,
                None,
            )
        }
        SampleFormat::U16 => {
            let mut analyzer = analyzer;
            device.build_input_stream(
                config,
                move |data: &[u16], _| analyzer.push_u16(data),
                error_callback,
                None,
            )
        }
        other => return Err(format!("暂不支持音频采样格式: {other:?}")),
    }
    .map_err(|error| format!("无法创建音频采集流: {error}"))
}

struct SpectrumAnalyzer {
    channels: usize,
    sample_rate: u32,
    samples: Vec<f32>,
    fft: Arc<dyn Fft<f32>>,
    fft_buffer: Vec<Complex32>,
    smoothed: [f32; BAND_COUNT],
    frame: Arc<RwLock<AudioSpectrumFrame>>,
}

impl SpectrumAnalyzer {
    fn new(sample_rate: u32, channels: usize, frame: Arc<RwLock<AudioSpectrumFrame>>) -> Self {
        let mut planner = FftPlanner::<f32>::new();
        Self {
            channels,
            sample_rate,
            samples: Vec::with_capacity(FFT_SIZE * 2),
            fft: planner.plan_fft_forward(FFT_SIZE),
            fft_buffer: vec![Complex32::new(0.0, 0.0); FFT_SIZE],
            smoothed: [0.0; BAND_COUNT],
            frame,
        }
    }

    fn push_f32(&mut self, data: &[f32]) {
        self.push_mono(data, |sample| sample);
    }

    fn push_i16(&mut self, data: &[i16]) {
        self.push_mono(data, |sample| sample as f32 / i16::MAX as f32);
    }

    fn push_u16(&mut self, data: &[u16]) {
        self.push_mono(data, |sample| sample as f32 / u16::MAX as f32 * 2.0 - 1.0);
    }

    fn push_mono<T: Copy>(&mut self, data: &[T], convert: impl Fn(T) -> f32) {
        for frame in data.chunks(self.channels) {
            let mono = frame.iter().copied().map(&convert).sum::<f32>() / frame.len() as f32;
            self.samples.push(mono.clamp(-1.0, 1.0));
        }
        while self.samples.len() >= FFT_SIZE {
            self.analyze();
            self.samples.drain(..HOP_SIZE);
        }
    }

    fn analyze(&mut self) {
        let mut rms_sum = 0.0;
        for (index, output) in self.fft_buffer.iter_mut().enumerate() {
            let sample = self.samples[index];
            rms_sum += sample * sample;
            let window =
                0.5 - 0.5 * (std::f32::consts::TAU * index as f32 / (FFT_SIZE - 1) as f32).cos();
            *output = Complex32::new(sample * window, 0.0);
        }
        self.fft.process(&mut self.fft_buffer);

        let rms = (rms_sum / FFT_SIZE as f32).sqrt();
        let nyquist = self.sample_rate as f32 / 2.0;
        let max_frequency = nyquist.clamp(80.0, 16_000.0);
        let min_frequency: f32 = 40.0;
        let log_range = (max_frequency / min_frequency).ln();

        for band in 0..BAND_COUNT {
            let low = min_frequency * (log_range * band as f32 / BAND_COUNT as f32).exp();
            let high = min_frequency * (log_range * (band + 1) as f32 / BAND_COUNT as f32).exp();
            let low_bin = ((low * FFT_SIZE as f32 / self.sample_rate as f32) as usize).max(1);
            let high_bin = ((high * FFT_SIZE as f32 / self.sample_rate as f32) as usize)
                .max(low_bin + 1)
                .min(FFT_SIZE / 2);
            let magnitude = self.fft_buffer[low_bin..high_bin]
                .iter()
                .map(|value| value.norm())
                .sum::<f32>()
                / (high_bin - low_bin) as f32
                / FFT_SIZE as f32;
            let db = 20.0 * magnitude.max(1.0e-7).log10();
            let normalized = ((db + 72.0) / 60.0).clamp(0.0, 1.0);
            let smoothing = if normalized > self.smoothed[band] {
                0.48
            } else {
                0.16
            };
            self.smoothed[band] += (normalized - self.smoothed[band]) * smoothing;
            if rms < 0.000_5 {
                self.smoothed[band] *= 0.72;
            }
        }

        update_frame(&self.frame, |frame| {
            frame.bands.copy_from_slice(&self.smoothed);
            frame.level = ((20.0 * rms.max(1.0e-7).log10() + 60.0) / 48.0).clamp(0.0, 1.0);
            frame.status = if rms < 0.000_5 { "silent" } else { "active" }.into();
            frame.error = None;
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_unknown_sources() {
        assert!(AudioSource::parse("unknown").is_err());
    }

    #[test]
    fn releasing_the_last_consumer_stops_the_shared_capture() {
        let state = AudioSpectrumState::default();
        state.consumers.store(1, Ordering::SeqCst);
        *state.source.lock().unwrap() = Some(AudioSource::Microphone);
        state.frame.write().unwrap().status = "active".into();
        let generation = state.generation.load(Ordering::SeqCst);

        let frame = state.release();

        assert_eq!(state.consumers.load(Ordering::SeqCst), 0);
        assert!(state.source.lock().unwrap().is_none());
        assert!(state.generation.load(Ordering::SeqCst) > generation);
        assert_eq!(frame.status, "idle");
    }

    #[test]
    fn fft_tracks_a_real_tone_and_silence_decays() {
        let frame = Arc::new(RwLock::new(AudioSpectrumFrame::default()));
        let mut analyzer = SpectrumAnalyzer::new(48_000, 1, Arc::clone(&frame));
        let tone: Vec<f32> = (0..FFT_SIZE)
            .map(|index| (std::f32::consts::TAU * 440.0 * index as f32 / 48_000.0).sin() * 0.5)
            .collect();
        analyzer.push_f32(&tone);
        let active = frame.read().unwrap().clone();
        assert_eq!(active.status, "active");
        assert!(active.level > 0.2);
        assert!(active.bands.iter().copied().fold(0.0, f32::max) > 0.2);

        analyzer.push_f32(&vec![0.0; FFT_SIZE * 4]);
        let silent = frame.read().unwrap().clone();
        assert_eq!(silent.status, "silent");
        assert!(silent.level < 0.01);
    }
}
