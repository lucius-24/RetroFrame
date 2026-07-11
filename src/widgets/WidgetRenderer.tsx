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
const ColorPalette = lazyNamed(() => import("./media/ColorPalette"), "ColorPalette");
const PixelArtWidget = lazyNamed(() => import("./pixel/PixelArtWidget"), "PixelArtWidget");
const StockWidget = lazyNamed(() => import("./finance/StockWidget"), "StockWidget");
const ExchangeRate = lazyNamed(() => import("./finance/ExchangeRate"), "ExchangeRate");
const CryptoPrice = lazyNamed(() => import("./finance/CryptoPrice"), "CryptoPrice");
const FundPrice = lazyNamed(() => import("./finance/FundPrice"), "FundPrice");
const GoldPrice = lazyNamed(() => import("./finance/GoldPrice"), "GoldPrice");
const RssWidget = lazyNamed(() => import("./info/RssWidget"), "RssWidget");
const JsonFormatter = lazyNamed(() => import("./dev/JsonFormatter"), "JsonFormatter");
const RegexTester = lazyNamed(() => import("./dev/RegexTester"), "RegexTester");
const TimestampConverter = lazyNamed(
  () => import("./dev/TimestampConverter"),
  "TimestampConverter",
);
const QrCode = lazyNamed(() => import("./dev/QrCode"), "QrCode");
const UnitConverter = lazyNamed(() => import("./dev/UnitConverter"), "UnitConverter");
const Snake = lazyNamed(() => import("./game/Snake"), "Snake");
const GameOfLife = lazyNamed(() => import("./game/GameOfLife"), "GameOfLife");
const ParticleField = lazyNamed(() => import("./game/ParticleField"), "ParticleField");
const TodoList = lazyNamed(() => import("./productivity/TodoList"), "TodoList");
const HabitTracker = lazyNamed(() => import("./productivity/HabitTracker"), "HabitTracker");
const WaterReminder = lazyNamed(() => import("./productivity/WaterReminder"), "WaterReminder");
const QuickNote = lazyNamed(() => import("./productivity/QuickNote"), "QuickNote");
const Calculator = lazyNamed(() => import("./productivity/Calculator"), "Calculator");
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
          className={className}
        />
      );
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
      return (
        <DateDisplay
          dateFormat={config.date_format as string}
          showWeekday={config.show_weekday as boolean}
          className={className}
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
          className={className}
        />
      );
    case "com.retroframe.album.gif":
      return <GifPlayer src={config.source as string} className={className} />;
    case "com.retroframe.system.cpu":
      return <SystemMonitor type="cpu" showChart color="var(--neon-green)" className={className} />;
    case "com.retroframe.system.memory":
      return (
        <SystemMonitor type="memory" showChart color="var(--neon-cyan)" className={className} />
      );
    case "com.retroframe.system.network":
      return <NetworkSpeed className={className} />;
    case "com.retroframe.system.disk":
      return <DiskSpace className={className} />;
    case "com.retroframe.system.uptime":
      return <SystemUptime className={className} />;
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
    case "com.retroframe.github":
      return (
        <GithubWidget
          owner={config.owner as string}
          repo={config.repo as string}
          className={className}
        />
      );
    case "com.retroframe.time.countdown":
      return (
        <Countdown
          targetDate={config.target_date as string}
          label={config.label as string}
          className={className}
        />
      );
    case "com.retroframe.time.pomodoro":
      return (
        <Pomodoro
          workMinutes={config.work_minutes as number}
          breakMinutes={config.break_minutes as number}
          className={className}
        />
      );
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
    // 新增组件
    case "com.retroframe.album.photowall":
      return <PhotoWall className={className} />;
    case "com.retroframe.media.palette":
      return <ColorPalette className={className} />;
    case "com.retroframe.dev.json":
      return <JsonFormatter className={className} />;
    case "com.retroframe.dev.regex":
      return <RegexTester className={className} />;
    case "com.retroframe.dev.timestamp":
      return <TimestampConverter className={className} />;
    case "com.retroframe.game.snake":
      return <Snake className={className} />;
    case "com.retroframe.game.life":
      return <GameOfLife className={className} />;
    case "com.retroframe.game.particle":
      return <ParticleField className={className} />;
    case "com.retroframe.date.calendar.month":
      return <MonthCalendar className={className} />;
    case "com.retroframe.productivity.todo":
      return <TodoList className={className} />;
    case "com.retroframe.productivity.habit":
      return <HabitTracker className={className} />;
    case "com.retroframe.productivity.water":
      return <WaterReminder className={className} />;
    case "com.retroframe.productivity.note":
      return <QuickNote className={className} />;
    case "com.retroframe.productivity.calculator":
      return <Calculator className={className} />;
    case "com.retroframe.dev.qrcode":
      return <QrCode className={className} />;
    case "com.retroframe.dev.unit":
      return <UnitConverter className={className} />;
    case "com.retroframe.finance.exchange":
      return <ExchangeRate className={className} />;
    case "com.retroframe.finance.crypto":
      return <CryptoPrice className={className} />;
    case "com.retroframe.finance.fund":
      return <FundPrice className={className} />;
    case "com.retroframe.finance.gold":
      return <GoldPrice className={className} />;
    case "com.retroframe.social.youtube":
      return <YoutubeStats channelId={config.channel_id as string} className={className} />;
    case "com.retroframe.social.bilibili":
      return <BilibiliStats uid={config.uid as string} className={className} />;
    default:
      return (
        <div className={`widget-unknown ${className}`}>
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
