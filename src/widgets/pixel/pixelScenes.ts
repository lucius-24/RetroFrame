export interface PixelScene {
  id: string;
  name: string;
  subtitle: string;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

const rect = (
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  width: number,
  height: number,
) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
};

function skyBands(ctx: CanvasRenderingContext2D, colors: string[], width: number, height: number) {
  const band = Math.ceil(height / colors.length);
  colors.forEach((color, index) => rect(ctx, color, 0, index * band, width, band + 1));
}

function seededDots(
  ctx: CanvasRenderingContext2D,
  seed: number,
  count: number,
  width: number,
  height: number,
  colors: string[],
) {
  let value = seed;
  for (let index = 0; index < count; index++) {
    value = (value * 9301 + 49297) % 233280;
    const x = Math.floor((value / 233280) * width);
    value = (value * 9301 + 49297) % 233280;
    const y = Math.floor((value / 233280) * height);
    rect(ctx, colors[index % colors.length], x, y, index % 7 === 0 ? 2 : 1, 1);
  }
}

function drawNightCamp(ctx: CanvasRenderingContext2D, width: number, height: number) {
  skyBands(ctx, ["#071229", "#0b1d3b", "#132b4f", "#1c3d5b"], width, 42);
  seededDots(ctx, 31, 44, width, 31, ["#eef9ff", "#9fd9ff", "#ffeab2"]);
  rect(ctx, "#fff6c7", 73, 8, 8, 8);
  rect(ctx, "#071229", 73, 8, 3, 3);
  ctx.fillStyle = "#0b1830";
  ctx.beginPath();
  ctx.moveTo(0, 42);
  ctx.lineTo(18, 24);
  ctx.lineTo(34, 39);
  ctx.lineTo(51, 20);
  ctx.lineTo(72, 40);
  ctx.lineTo(86, 29);
  ctx.lineTo(width, 39);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.fill();
  rect(ctx, "#102b28", 0, 43, width, height - 43);
  for (let x = 1; x < width; x += 9) {
    rect(ctx, "#071b1a", x + 2, 35, 2, 15);
    rect(ctx, "#0b2420", x, 38, 6, 3);
    rect(ctx, "#0b2420", x - 1, 41, 8, 3);
  }
  ctx.fillStyle = "#d95b43";
  ctx.beginPath();
  ctx.moveTo(36, 58);
  ctx.lineTo(45, 47);
  ctx.lineTo(55, 58);
  ctx.fill();
  ctx.fillStyle = "#f3a447";
  ctx.beginPath();
  ctx.moveTo(45, 48);
  ctx.lineTo(45, 58);
  ctx.lineTo(55, 58);
  ctx.fill();
  rect(ctx, "#6d321f", 66, 59, 10, 2);
  rect(ctx, "#ff7b35", 69, 54, 4, 5);
  rect(ctx, "#ffd75a", 70, 52, 2, 5);
}

function drawNeonAlley(ctx: CanvasRenderingContext2D, width: number, height: number) {
  rect(ctx, "#060713", 0, 0, width, height);
  rect(ctx, "#101129", 0, 0, 26, 49);
  rect(ctx, "#17122f", 70, 0, 26, 49);
  for (let y = 5; y < 44; y += 8) {
    rect(ctx, y % 16 ? "#14d9d0" : "#ff3da4", 4, y, 4, 3);
    rect(ctx, "#6944ff", 17, y + 2, 5, 2);
    rect(ctx, "#ffca3a", 76, y, 5, 3);
    rect(ctx, "#ff3d81", 88, y + 3, 4, 2);
  }
  rect(ctx, "#09182a", 26, 8, 44, 40);
  rect(ctx, "#13e7d2", 28, 12, 9, 19);
  rect(ctx, "#08111e", 30, 14, 5, 15);
  rect(ctx, "#ff3da4", 61, 17, 7, 16);
  rect(ctx, "#14091d", 63, 19, 3, 12);
  ctx.fillStyle = "#111426";
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(34, 42);
  ctx.lineTo(62, 42);
  ctx.lineTo(96, 64);
  ctx.fill();
  rect(ctx, "#15a5a8", 31, 47, 3, 15);
  rect(ctx, "#b02678", 62, 48, 3, 14);
  rect(ctx, "#d3b335", 47, 44, 2, 18);
  rect(ctx, "#3f3568", 15, 55, 19, 1);
  rect(ctx, "#7b255f", 62, 57, 20, 1);
  rect(ctx, "#1fe2d2", 45, 35, 6, 8);
  rect(ctx, "#0b0c17", 46, 38, 4, 6);
}

function drawCoastalRail(ctx: CanvasRenderingContext2D, width: number, height: number) {
  skyBands(ctx, ["#ffd5a8", "#ffba88", "#e87a70", "#8b5d88"], width, 38);
  rect(ctx, "#ffe29c", 73, 11, 10, 10);
  rect(ctx, "#4c638d", 0, 38, width, height - 38);
  for (let y = 41; y < 63; y += 5) {
    rect(ctx, y % 10 === 1 ? "#83bad0" : "#6d91ad", 0, y, width, 1);
  }
  ctx.fillStyle = "#263f4b";
  ctx.beginPath();
  ctx.moveTo(0, 31);
  ctx.lineTo(22, 25);
  ctx.lineTo(36, 36);
  ctx.lineTo(36, 64);
  ctx.lineTo(0, 64);
  ctx.fill();
  rect(ctx, "#1c2b32", 0, 45, 42, 19);
  rect(ctx, "#d7c6a1", 5, 34, 50, 7);
  rect(ctx, "#b84f45", 6, 35, 48, 4);
  for (let x = 10; x < 51; x += 8) rect(ctx, "#bde4e8", x, 35, 5, 2);
  rect(ctx, "#54382f", 1, 42, 57, 2);
  for (let x = 4; x < 58; x += 7) rect(ctx, "#362824", x, 44, 1, 4);
  rect(ctx, "#faf2d2", 83, 29, 3, 11);
  rect(ctx, "#c64e47", 81, 28, 7, 3);
}

function drawMountainDawn(ctx: CanvasRenderingContext2D, width: number, height: number) {
  skyBands(ctx, ["#25365f", "#725777", "#d47770", "#f4b47a"], width, 43);
  rect(ctx, "#ffe39a", 12, 17, 9, 9);
  ctx.fillStyle = "#475169";
  ctx.beginPath();
  ctx.moveTo(0, 49);
  ctx.lineTo(24, 28);
  ctx.lineTo(38, 43);
  ctx.lineTo(58, 17);
  ctx.lineTo(91, 48);
  ctx.lineTo(96, 43);
  ctx.lineTo(96, 64);
  ctx.lineTo(0, 64);
  ctx.fill();
  ctx.fillStyle = "#dbe7e8";
  ctx.beginPath();
  ctx.moveTo(45, 34);
  ctx.lineTo(58, 17);
  ctx.lineTo(70, 29);
  ctx.lineTo(64, 27);
  ctx.lineTo(60, 34);
  ctx.lineTo(55, 28);
  ctx.lineTo(51, 36);
  ctx.fill();
  rect(ctx, "#182c31", 0, 49, width, height - 49);
  for (let x = 4; x < 94; x += 11) {
    rect(ctx, "#101f22", x + 2, 43, 2, 16);
    rect(ctx, "#173337", x, 46, 6, 3);
    rect(ctx, "#173337", x - 1, 50, 8, 3);
  }
  rect(ctx, "#efc56d", 35, 55, 24, 2);
}

function drawDeepSpace(ctx: CanvasRenderingContext2D, width: number, height: number) {
  rect(ctx, "#03040d", 0, 0, width, height);
  seededDots(ctx, 97, 72, width, height, ["#e9f4ff", "#7ddcff", "#b397ff", "#ff9acb"]);
  rect(ctx, "#392b78", 4, 36, 28, 20);
  rect(ctx, "#6d4fa2", 7, 32, 22, 6);
  rect(ctx, "#a76bb1", 10, 29, 16, 4);
  rect(ctx, "#de8db4", 15, 27, 7, 3);
  rect(ctx, "#221b51", 4, 50, 28, 8);
  rect(ctx, "#d9e5ee", 59, 26, 17, 9);
  rect(ctx, "#718ca6", 55, 29, 5, 4);
  rect(ctx, "#718ca6", 76, 29, 7, 4);
  rect(ctx, "#38d4d4", 64, 28, 7, 4);
  rect(ctx, "#eaf3e6", 65, 40, 6, 9);
  rect(ctx, "#b8c8c8", 63, 42, 2, 8);
  rect(ctx, "#b8c8c8", 71, 42, 2, 8);
  rect(ctx, "#f1c15b", 66, 37, 4, 4);
  rect(ctx, "#7de4d7", 66, 36, 4, 2);
  rect(ctx, "#ff795b", 57, 31, 3, 2);
  rect(ctx, "#ffca55", 54, 31, 3, 2);
}

function drawSakuraShrine(ctx: CanvasRenderingContext2D, width: number, height: number) {
  skyBands(ctx, ["#26234b", "#514065", "#9a6377", "#dfa081"], width, 42);
  rect(ctx, "#ffe3b2", 75, 9, 8, 8);
  rect(ctx, "#21243d", 0, 42, width, height - 42);
  rect(ctx, "#a84450", 37, 24, 22, 3);
  rect(ctx, "#d05b5d", 34, 21, 28, 4);
  rect(ctx, "#732e3d", 39, 27, 3, 28);
  rect(ctx, "#732e3d", 54, 27, 3, 28);
  rect(ctx, "#b74b51", 37, 31, 22, 3);
  rect(ctx, "#3d2638", 42, 34, 12, 21);
  rect(ctx, "#d6a678", 45, 37, 6, 18);
  ctx.fillStyle = "#6e355b";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(34, 0);
  ctx.lineTo(29, 13);
  ctx.lineTo(17, 11);
  ctx.lineTo(12, 21);
  ctx.lineTo(0, 19);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(96, 0);
  ctx.lineTo(72, 0);
  ctx.lineTo(76, 10);
  ctx.lineTo(68, 16);
  ctx.lineTo(82, 17);
  ctx.lineTo(88, 24);
  ctx.lineTo(96, 22);
  ctx.fill();
  seededDots(ctx, 143, 35, width, 34, ["#ffb0bd", "#f07b9a", "#ffd0d0"]);
  ctx.fillStyle = "#7e6b79";
  ctx.beginPath();
  ctx.moveTo(39, 64);
  ctx.lineTo(45, 55);
  ctx.lineTo(51, 55);
  ctx.lineTo(59, 64);
  ctx.fill();
}

export const PIXEL_ART_SCENES: PixelScene[] = [
  { id: "night-camp", name: "星夜露营", subtitle: "8-BIT NIGHT CAMP", draw: drawNightCamp },
  { id: "neon-alley", name: "霓虹雨巷", subtitle: "NEON AFTER RAIN", draw: drawNeonAlley },
  { id: "coastal-rail", name: "海岸列车", subtitle: "COASTLINE EXPRESS", draw: drawCoastalRail },
  { id: "mountain-dawn", name: "雪山日出", subtitle: "FIRST LIGHT", draw: drawMountainDawn },
  { id: "deep-space", name: "深空漂流", subtitle: "LONELY ORBIT", draw: drawDeepSpace },
  { id: "sakura-shrine", name: "樱花神社", subtitle: "SAKURA TWILIGHT", draw: drawSakuraShrine },
];
