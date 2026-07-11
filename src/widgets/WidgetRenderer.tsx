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
// 新增组件
import { PhotoWall } from "./album/PhotoWall";
import { ColorPalette } from "./media/ColorPalette";
import { JsonFormatter } from "./dev/JsonFormatter";
import { RegexTester } from "./dev/RegexTester";
import { TimestampConverter } from "./dev/TimestampConverter";
import { Snake } from "./game/Snake";
import { GameOfLife } from "./game/GameOfLife";
import { ParticleField } from "./game/ParticleField";
import { MonthCalendar } from "./date/MonthCalendar";
import { TodoList } from "./productivity/TodoList";
import { HabitTracker } from "./productivity/HabitTracker";
import { WaterReminder } from "./productivity/WaterReminder";
import { QuickNote } from "./productivity/QuickNote";
import { Calculator } from "./productivity/Calculator";
import { QrCode } from "./dev/QrCode";
import { UnitConverter } from "./dev/UnitConverter";
import { ExchangeRate } from "./finance/ExchangeRate";
import { CryptoPrice } from "./finance/CryptoPrice";
import { FundPrice } from "./finance/FundPrice";
import { GoldPrice } from "./finance/GoldPrice";
import { YoutubeStats } from "./social/YoutubeStats";
import { BilibiliStats } from "./social/BilibiliStats";

interface WidgetRendererProps {
  widgetId: string;
  config?: Record<string, unknown>;
  className?: string;
  mode?: "scene" | "standalone" | "preview";
}

export function WidgetRenderer({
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
