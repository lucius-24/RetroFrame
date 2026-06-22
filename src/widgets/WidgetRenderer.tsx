import { VideoPlayer } from "./media/VideoPlayer";
import { MusicSpectrum } from "./media/MusicSpectrum";
import { PixelArtWidget } from "./pixel/PixelArtWidget";
import { Anniversary } from "./time/Anniversary";
import { StockWidget } from "./finance/StockWidget";
import { RssWidget } from "./info/RssWidget";
import { DigitalClock } from "./clock/DigitalClock";
import { FlipClock } from "./clock/FlipClock";
import { AnalogClock } from "./clock/AnalogClock";
import { WorldClock } from "./clock/WorldClock";
import { NixieClock } from "./clock/NixieClock";
import { CrtClock } from "./clock/CrtClock";
import { LunarCalendar } from "./clock/LunarCalendar";
import { Stopwatch } from "./clock/Stopwatch";
import { DateDisplay } from "./date/DateDisplay";
import { ImageAlbum } from "./album/ImageAlbum";
import { GifPlayer } from "./album/GifPlayer";
import { SystemMonitor } from "./system/SystemMonitor";
import { DiskSpace } from "./system/DiskSpace";
import { SystemUptime } from "./system/SystemUptime";
import { WeatherWidget } from "./weather/WeatherWidget";
import { GithubWidget } from "./github/GithubWidget";
import { Countdown } from "./time/Countdown";
import { Pomodoro } from "./time/Pomodoro";
import { NetworkSpeed } from "./network/NetworkSpeed";
import { NetworkInfo } from "./network/NetworkInfo";
import { SubscriptionTracker } from "./subscription/SubscriptionTracker";
import { HttpMonitor } from "./monitor/HttpMonitor";

interface WidgetRendererProps {
  widgetId: string;
  config?: Record<string, unknown>;
  className?: string;
}

export function WidgetRenderer({ widgetId, config = {}, className = "" }: WidgetRendererProps) {

  switch (widgetId) {
    case "com.retroframe.clock.digital":
      return <DigitalClock format={config.format as "12h" | "24h"} showSeconds={config.show_seconds as boolean} className={className} />;
    case "com.retroframe.clock.flip":
      return <FlipClock format={config.format as "12h" | "24h"} showSeconds={config.show_seconds as boolean} className={className} />;
    case "com.retroframe.clock.analog":
      return <AnalogClock className={className} />;
    case "com.retroframe.clock.nixie":
      return <NixieClock className={className} />;
    case "com.retroframe.clock.crt":
      return <CrtClock className={className} />;
    case "com.retroframe.clock.lunar":
      return <LunarCalendar className={className} />;
    case "com.retroframe.clock.world":
      return <WorldClock zones={config.zones as string[]} className={className} />;
    case "com.retroframe.clock.stopwatch":
      return <Stopwatch className={className} />;
    case "com.retroframe.date.calendar":
    case "com.retroframe.date":
      return <DateDisplay dateFormat={config.date_format as string} showWeekday={config.show_weekday as boolean} className={className} />;
    case "com.retroframe.album.image":
      return <ImageAlbum sourceDirs={config.source_dirs as string[]} mode={config.mode as "sequential" | "random"} transition={config.transition as "fade" | "slide" | "kenburns" | "none"} intervalSec={config.interval_sec as number} showInfo={config.show_info as boolean} className={className} />;
    case "com.retroframe.album.gif":
      return <GifPlayer src={config.source as string} className={className} />;
    case "com.retroframe.system.cpu":
      return <SystemMonitor type="cpu" showChart color="var(--neon-green)" className={className} />;
    case "com.retroframe.system.memory":
      return <SystemMonitor type="memory" showChart color="var(--neon-cyan)" className={className} />;
    case "com.retroframe.system.network":
      return <NetworkSpeed className={className} />;
    case "com.retroframe.system.disk":
      return <DiskSpace className={className} />;
    case "com.retroframe.system.uptime":
      return <SystemUptime className={className} />;
    case "com.retroframe.weather":
      return <WeatherWidget city={config.city as string} lat={config.lat as number} lon={config.lon as number} className={className} />;
    case "com.retroframe.github":
      return <GithubWidget owner={config.owner as string} repo={config.repo as string} className={className} />;
    case "com.retroframe.time.countdown":
      return <Countdown targetDate={config.target_date as string} label={config.label as string} className={className} />;
    case "com.retroframe.time.pomodoro":
      return <Pomodoro workMinutes={config.work_minutes as number} breakMinutes={config.break_minutes as number} className={className} />;
    case "com.retroframe.network.info":
      return <NetworkInfo className={className} />;
    case "com.retroframe.subscription":
      return <SubscriptionTracker className={className} />;
    case "com.retroframe.media.video":
      return <VideoPlayer src={config.source as string} className={className} />;
    case "com.retroframe.music.spectrum":
      return <MusicSpectrum className={className} />;
    case "com.retroframe.pixel":
      return <PixelArtWidget className={className} />;
    case "com.retroframe.time.anniversary":
      return <Anniversary className={className} />;
    case "com.retroframe.time.stopwatch":
      return <Stopwatch className={className} />;
    case "com.retroframe.stock":
      return <StockWidget className={className} />;
    case "com.retroframe.rss":
      return <RssWidget className={className} />;
    case "com.retroframe.http_monitor":
      return <HttpMonitor className={className} />;
    default:
      return <div className={`widget-unknown ${className}`}><span>未知组件: {widgetId}</span></div>;
  }
}
