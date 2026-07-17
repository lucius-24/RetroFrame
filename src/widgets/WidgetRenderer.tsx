import { lazy, Suspense, type ComponentType } from "react";
import { WidgetErrorBoundary } from "../features/scene/WidgetErrorBoundary";

function lazyNamed<T extends ComponentType<Record<string, unknown>>>(
  loader: () => Promise<Record<string, unknown>>,
  exportName: string,
) {
  return lazy(async () => ({ default: (await loader())[exportName] as T }));
}

const DigitalClock = lazyNamed(() => import("./clock/DigitalClock"), "DigitalClock");
const FlipClock = lazyNamed(() => import("./clock/FlipClock"), "FlipClock");
const AnalogClock = lazyNamed(() => import("./clock/AnalogClock"), "AnalogClock");
const WorldClock = lazyNamed(() => import("./clock/WorldClock"), "WorldClock");
const NixieClock = lazyNamed(() => import("./clock/NixieClock"), "NixieClock");
const CrtClock = lazyNamed(() => import("./clock/CrtClock"), "CrtClock");
const LunarCalendar = lazyNamed(() => import("./clock/LunarCalendar"), "LunarCalendar");
const Stopwatch = lazyNamed(() => import("./clock/Stopwatch"), "Stopwatch");
const DateDisplay = lazyNamed(() => import("./date/DateDisplay"), "DateDisplay");
const MonthCalendar = lazyNamed(() => import("./date/MonthCalendar"), "MonthCalendar");
const ImageAlbum = lazyNamed(() => import("./album/ImageAlbum"), "ImageAlbum");
const GifPlayer = lazyNamed(() => import("./album/GifPlayer"), "GifPlayer");
const PhotoWall = lazyNamed(() => import("./album/PhotoWall"), "PhotoWall");
const SystemMonitor = lazyNamed(() => import("./system/SystemMonitor"), "SystemMonitor");
const DiskSpace = lazyNamed(() => import("./system/DiskSpace"), "DiskSpace");
const SystemUptime = lazyNamed(() => import("./system/SystemUptime"), "SystemUptime");
const WeatherWidget = lazyNamed(() => import("./weather/WeatherWidget"), "WeatherWidget");
const HourlyWeatherWidget = lazyNamed(
  () => import("./weather/HourlyWeatherWidget"),
  "HourlyWeatherWidget",
);
const CodexUsageWidget = lazyNamed(() => import("./codex/CodexUsageWidget"), "CodexUsageWidget");
const GithubWidget = lazyNamed(() => import("./github/GithubWidget"), "GithubWidget");
const Countdown = lazyNamed(() => import("./time/Countdown"), "Countdown");
const Pomodoro = lazyNamed(() => import("./time/Pomodoro"), "Pomodoro");
const Anniversary = lazyNamed(() => import("./time/Anniversary"), "Anniversary");
const NetworkSpeed = lazyNamed(() => import("./network/NetworkSpeed"), "NetworkSpeed");
const NetworkInfo = lazyNamed(() => import("./network/NetworkInfo"), "NetworkInfo");
const SubscriptionTracker = lazyNamed(
  () => import("./subscription/SubscriptionTracker"),
  "SubscriptionTracker",
);
const HttpMonitor = lazyNamed(() => import("./monitor/HttpMonitor"), "HttpMonitor");
const VideoPlayer = lazyNamed(() => import("./media/VideoPlayer"), "VideoPlayer");
const MusicSpectrum = lazyNamed(() => import("./media/MusicSpectrum"), "MusicSpectrum");
const PixelArtWidget = lazyNamed(() => import("./pixel/PixelArtWidget"), "PixelArtWidget");
const StockWidget = lazyNamed(() => import("./finance/StockWidget"), "StockWidget");
const ExchangeRate = lazyNamed(() => import("./finance/ExchangeRate"), "ExchangeRate");
const CryptoPrice = lazyNamed(() => import("./finance/CryptoPrice"), "CryptoPrice");
const FundPrice = lazyNamed(() => import("./finance/FundPrice"), "FundPrice");
const GoldPrice = lazyNamed(() => import("./finance/GoldPrice"), "GoldPrice");
const RssWidget = lazyNamed(() => import("./info/RssWidget"), "RssWidget");
const TodoList = lazyNamed(() => import("./productivity/TodoList"), "TodoList");
const YoutubeStats = lazyNamed(() => import("./social/YoutubeStats"), "YoutubeStats");
const BilibiliStats = lazyNamed(() => import("./social/BilibiliStats"), "BilibiliStats");

interface WidgetRendererProps {
  widgetId: string;
  config?: Record<string, unknown>;
  className?: string;
  mode?: "scene" | "standalone" | "preview";
}

function WidgetContent({
  widgetId,
  config = {},
  className = "",
  mode = "scene",
}: WidgetRendererProps) {
  const renderClassName = `widget-render widget-render--${mode} ${className}`.trim();

  switch (widgetId) {
    case "com.retroframe.clock.digital":
      return (
        <DigitalClock
          format={config.format as "12h" | "24h"}
          showSeconds={config.show_seconds as boolean}
          className={renderClassName}
        />
      );
    case "com.retroframe.clock.flip":
      return (
        <FlipClock
          format={config.format as "12h" | "24h"}
          showSeconds={config.show_seconds as boolean}
          className={renderClassName}
        />
      );
    case "com.retroframe.clock.analog":
      return <AnalogClock className={renderClassName} />;
    case "com.retroframe.clock.nixie":
      return <NixieClock className={renderClassName} />;
    case "com.retroframe.clock.crt":
      return <CrtClock className={renderClassName} />;
    case "com.retroframe.clock.lunar":
      return <LunarCalendar className={renderClassName} />;
    case "com.retroframe.clock.world":
      return <WorldClock zones={config.zones as string[]} className={renderClassName} />;
    case "com.retroframe.clock.stopwatch":
      return <Stopwatch className={renderClassName} />;
    case "com.retroframe.date.calendar":
    case "com.retroframe.date":
      return (
        <DateDisplay
          dateFormat={config.date_format as string}
          showWeekday={config.show_weekday as boolean}
          className={renderClassName}
        />
      );
    case "com.retroframe.album.image":
      return (
        <ImageAlbum
          sourceDirs={config.source_dirs as string[]}
          mode={config.mode as "sequential" | "random"}
          transition={config.transition as "fade" | "slide" | "kenburns" | "none"}
          intervalSec={config.interval_sec as number}
          showInfo={config.show_info as boolean}
          className={renderClassName}
        />
      );
    case "com.retroframe.album.gif":
      return <GifPlayer src={config.source as string} className={renderClassName} />;
    case "com.retroframe.system.cpu":
      return (
        <SystemMonitor type="cpu" showChart color="var(--neon-green)" className={renderClassName} />
      );
    case "com.retroframe.system.memory":
      return (
        <SystemMonitor
          type="memory"
          showChart
          color="var(--neon-cyan)"
          className={renderClassName}
        />
      );
    case "com.retroframe.system.network":
      return <NetworkSpeed className={renderClassName} />;
    case "com.retroframe.system.disk":
      return <DiskSpace className={renderClassName} />;
    case "com.retroframe.system.uptime":
      return <SystemUptime className={renderClassName} />;
    case "com.retroframe.weather":
      return (
        <WeatherWidget
          city={config.city as string}
          lat={config.lat as number}
          lon={config.lon as number}
          configurable={mode !== "preview"}
          className={renderClassName}
        />
      );
    case "com.retroframe.weather.hourly":
      return (
        <HourlyWeatherWidget
          city={config.city as string}
          lat={config.lat as number}
          lon={config.lon as number}
          className={renderClassName}
        />
      );
    case "com.retroframe.codex.usage":
      return <CodexUsageWidget className={renderClassName} />;
    case "com.retroframe.github":
      return (
        <GithubWidget
          owner={config.owner as string}
          repo={config.repo as string}
          className={renderClassName}
        />
      );
    case "com.retroframe.time.countdown":
      return (
        <Countdown
          targetDate={config.target_date as string}
          label={config.label as string}
          className={renderClassName}
        />
      );
    case "com.retroframe.time.pomodoro":
      return (
        <Pomodoro
          workMinutes={config.work_minutes as number}
          breakMinutes={config.break_minutes as number}
          className={renderClassName}
        />
      );
    case "com.retroframe.network.info":
      return <NetworkInfo className={renderClassName} />;
    case "com.retroframe.subscription":
      return <SubscriptionTracker className={renderClassName} />;
    case "com.retroframe.media.video":
      return <VideoPlayer src={config.source as string} className={renderClassName} />;
    case "com.retroframe.music.spectrum":
      return <MusicSpectrum className={renderClassName} />;
    case "com.retroframe.pixel":
      return <PixelArtWidget className={renderClassName} />;
    case "com.retroframe.time.anniversary":
      return <Anniversary className={renderClassName} />;
    case "com.retroframe.time.stopwatch":
      return <Stopwatch className={renderClassName} />;
    case "com.retroframe.stock":
      return <StockWidget className={renderClassName} />;
    case "com.retroframe.rss":
      return <RssWidget className={renderClassName} />;
    case "com.retroframe.http_monitor":
      return <HttpMonitor className={renderClassName} />;
    // 新增组件
    case "com.retroframe.album.photowall":
      return <PhotoWall className={renderClassName} />;
    case "com.retroframe.date.calendar.month":
      return <MonthCalendar className={renderClassName} />;
    case "com.retroframe.productivity.todo":
      return <TodoList className={renderClassName} />;
    case "com.retroframe.finance.exchange":
      return <ExchangeRate className={renderClassName} />;
    case "com.retroframe.finance.crypto":
      return <CryptoPrice className={renderClassName} />;
    case "com.retroframe.finance.fund":
      return <FundPrice className={renderClassName} />;
    case "com.retroframe.finance.gold":
      return <GoldPrice className={renderClassName} />;
    case "com.retroframe.social.youtube":
      return <YoutubeStats channelId={config.channel_id as string} className={renderClassName} />;
    case "com.retroframe.social.bilibili":
      return <BilibiliStats uid={config.uid as string} className={renderClassName} />;
    default:
      return (
        <div className={`widget-unknown ${renderClassName}`}>
          <span>未知组件: {widgetId}</span>
        </div>
      );
  }
}

export function WidgetRenderer(props: WidgetRendererProps) {
  return (
    <WidgetErrorBoundary widgetId={props.widgetId} onRetry={() => window.location.reload()}>
      <Suspense
        fallback={
          <div className={`widget-loading ${props.className ?? ""}`.trim()} role="status">
            <span className="widget-loading__indicator" aria-hidden="true" />
            <span>正在加载组件…</span>
          </div>
        }
      >
        <WidgetContent {...props} />
      </Suspense>
    </WidgetErrorBoundary>
  );
}
