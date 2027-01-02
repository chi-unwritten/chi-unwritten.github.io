/* ==========================================================================
   CHI — In Space · procedural textures & material library
   Everything on the walls is computed here on small 2D canvases: board-formed
   concrete (seams and tie holes), lime plaster, honed stone floors, terrazzo,
   the frosted luminous ceiling, the engraved title wall and the museum labels.
   No external texture or model is loaded.
   ========================================================================== */

import * as THREE from "../vendor/three.module.min.js";

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

const SERIF = '"Iowan Old Style","Palatino Linotype",Palatino,Georgia,"Times New Roman","Noto Serif CJK KR","AppleMyungjo",serif';
const SANS = '"Helvetica Neue",Helvetica,"Inter","Segoe UI",Roboto,"Noto Sans CJK KR","Apple SD Gothic Neo",sans-serif';

/* -------------------------------------------------------------- surfaces */

function surfaceTexture(renderer, o) {
  const S = o.size || 384;
  const c = canvas(S, S);
  const ctx = c.getContext("2d");
  const r = rng(o.seed || 1);

  ctx.fillStyle = o.base;
  ctx.fillRect(0, 0, S, S);

  // soft mottles, drawn wrapped so the tile repeats without hard seams
  const n = o.mottles == null ? 90 : o.mottles;
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S;
    const rad = (0.04 + Math.pow(r(), 1.8) * 0.32) * S;
    const light = r() > 0.5;
    const col = light ? o.light : o.dark;
    const a = (o.mottleAlpha || 0.05) * (0.5 + r() * 0.8);
    for (let ox = -S; ox <= S; ox += S) {
      for (let oy = -S; oy <= S; oy += S) {
        if (x + ox + rad < 0 || x + ox - rad > S || y + oy + rad < 0 || y + oy - rad > S) continue;
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        g.addColorStop(0, `rgba(${col},${a.toFixed(3)})`);
        g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
    }
  }

  // vertical / horizontal faint streaks
  if (o.streaks) {
    for (let i = 0; i < o.streaks; i++) {
      const x = r() * S, w = 1 + r() * 3;
      ctx.fillStyle = `rgba(${r() > 0.5 ? o.light : o.dark},${(0.015 + r() * 0.03).toFixed(3)})`;
      ctx.fillRect(x, 0, w, S);
    }
  }

  // board-form seams + tie holes (board-formed concrete)
  if (o.seams) {
    const step = S / (o.seamsPer || 2);
    ctx.lineWidth = Math.max(1, S / 380);
    for (let i = 0; i < o.seamsPer; i++) {
      const p = Math.round(i * step) + 0.5;
      ctx.strokeStyle = "rgba(0,0,0,0.16)";
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.055)";
      ctx.beginPath(); ctx.moveTo(0, p + 2); ctx.lineTo(S, p + 2); ctx.stroke();
      if (o.verticalSeams) {
        ctx.strokeStyle = "rgba(0,0,0,0.09)";
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.stroke();
      }
    }
  }

  if (o.tieHoles) {
    const n2 = o.tieHoles;
    const cell = S / n2;
    for (let iy = 0; iy < n2; iy++) {
      for (let ix = 0; ix < n2; ix++) {
        const x = cell * (ix + 0.5), y = cell * (iy + 0.5);
        ctx.fillStyle = "rgba(0,0,0,0.22)";
        ctx.beginPath(); ctx.arc(x, y, S / 115, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(0,0,0,0.30)";
        ctx.beginPath(); ctx.arc(x, y, S / 260, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.10)";
        ctx.lineWidth = Math.max(1, S / 512);
        ctx.beginPath(); ctx.arc(x, y, S / 100, 0.4, 2.2); ctx.stroke();
      }
    }
  }

  // floor tile joints
  if (o.tiles) {
    const step = S / o.tiles;
    ctx.lineWidth = Math.max(1, S / 400);
    for (let i = 0; i < o.tiles; i++) {
      const p = Math.round(i * step) + 0.5;
      ctx.strokeStyle = o.tileColor || "rgba(0,0,0,0.22)";
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.stroke();
    }
  }

  // hairline cracks — a dried surface flaking into fine fissures (drawn wrapped so the tile joins)
  if (o.crackle) {
    for (let i = 0; i < o.crackle; i++) {
      const x0 = r() * S, y0 = r() * S;
      let ang = r() * Math.PI * 2;
      const pts = [[x0, y0]];
      let x = x0, y = y0;
      const segs = 2 + Math.floor(r() * 4);
      for (let k = 0; k < segs; k++) {
        ang += (r() - 0.5) * 1.3;
        const len = S * (0.035 + r() * 0.085);
        x += Math.cos(ang) * len; y += Math.sin(ang) * len;
        pts.push([x, y]);
      }
      const lw = Math.max(1, S / (440 + r() * 420));
      const al = 0.13 + r() * 0.20;
      for (let ox = -S; ox <= S; ox += S) {
        for (let oy = -S; oy <= S; oy += S) {
          ctx.strokeStyle = `rgba(${o.crackColor || "28,22,16"},${al.toFixed(3)})`;
          ctx.lineWidth = lw;
          ctx.beginPath();
          pts.forEach((pt, j) => (j === 0 ? ctx.moveTo(pt[0] + ox, pt[1] + oy) : ctx.lineTo(pt[0] + ox, pt[1] + oy)));
          ctx.stroke();
        }
      }
    }
  }

  // grain
  const img = ctx.getImageData(0, 0, S, S);
  const d = img.data;
  const grain = o.grain == null ? 6 : o.grain;
  for (let i = 0; i < d.length; i += 4) {
    const g = (r() - 0.5) * grain;
    d[i] += g; d[i + 1] += g; d[i + 2] += g;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

/* --------------------------------------------------------------- sky env */

function environmentTexture(renderer) {
  const c = canvas(1024, 512);
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, "#fbf9f4");
  g.addColorStop(0.30, "#dedad0");
  g.addColorStop(0.48, "#9c968b");
  g.addColorStop(0.54, "#5a564f");
  g.addColorStop(0.75, "#25231f");
  g.addColorStop(1.0, "#111110");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  // a soft sun patch so polished stone has something to catch
  const sg = ctx.createRadialGradient(300, 150, 0, 300, 150, 220);
  sg.addColorStop(0, "rgba(255,246,228,0.9)");
  sg.addColorStop(1, "rgba(255,246,228,0)");
  ctx.fillStyle = sg;
  ctx.fillRect(40, 0, 520, 360);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ----------------------------------------------------- luminous ceiling */

function luminousTexture() {
  const S = 512;
  const c = canvas(S, S);
  const ctx = c.getContext("2d");
  const r = rng(77);

  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.1, S * 0.5, S * 0.5, S * 0.72);
  g.addColorStop(0, "#f6f7f4");
  g.addColorStop(1, "#dfe2df");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // etched glass: frosted grain
  for (let i = 0; i < 260; i++) {
    const x = r() * S, y = r() * S, rad = 20 + r() * 90;
    const gg = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const a = 0.02 + r() * 0.03;
    gg.addColorStop(0, r() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(150,160,165,${a})`);
    gg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gg;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // panel joints (4 × 4, like the hanging glass ceilings of KUB)
  ctx.lineWidth = 4;
  for (let i = 0; i <= 4; i++) {
    const p = (i * S) / 4;
    ctx.strokeStyle = "rgba(96,104,110,0.42)";
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(p + 3, 0); ctx.lineTo(p + 3, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p + 3); ctx.lineTo(S, p + 3); ctx.stroke();
    ctx.lineWidth = 4;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/* ----------------------------------------------------------- typography */

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(" ");
  const lines = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur); cur = w;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

function spaced(ctx, text, x, y, spacing, align) {
  if (ctx.letterSpacing !== undefined) {
    ctx.letterSpacing = spacing + "px";
    ctx.textAlign = align || "left";
    ctx.fillText(text, x, y);
    ctx.letterSpacing = "0px";
    ctx.textAlign = "left";
    return;
  }
  // fallback: manual tracking
  const chars = [...text];
  let total = 0;
  for (const ch of chars) total += ctx.measureText(ch).width + spacing;
  total -= spacing;
  let cx = align === "right" ? x - total : align === "center" ? x - total / 2 : x;
  ctx.textAlign = "left";
  for (const ch of chars) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}

function titleWallTexture() {
  const W = 1024, H = 1280;
  const OW = 768, OH = 960;
  const c = canvas(OW, OH);
  const ctx = c.getContext("2d");
  ctx.scale(OW / W, OH / H);
  ctx.clearRect(0, 0, W, H);
  const ink = "rgba(17,16,19,0.90)";
  const soft = "rgba(17,16,19,0.62)";
  const rust = "rgba(150,66,45,0.95)";

  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = soft;
  ctx.font = `400 21px ${SANS}`;
  spaced(ctx, "ONLINE EXHIBITION · 2026", 88, 108, 5);

  ctx.fillStyle = ink;
  ctx.font = `400 178px ${SERIF}`;
  spaced(ctx, "CHI", 82, 276, 18);

  ctx.font = `400 50px ${SERIF}`;
  ctx.fillStyle = ink;
  ctx.fillText("One hundred and fifteen works in space", 88, 356);

  ctx.font = `400 27px ${SERIF}`;
  ctx.fillStyle = soft;
  ctx.fillText("백열다섯 점의 작업, 공간에 놓다", 90, 402);

  ctx.fillStyle = rust;
  ctx.fillRect(90, 448, 74, 3);

  const rows = [
    ["01", "Unwritten Revision", "지워지지 않은 수정"],
    ["02", "Breathing Grid", "호흡하는 격자"],
    ["03", "Exposed Several Times", "여러 번 찍힌 것"],
    ["04", "The Last Stroke", "마지막 한 획"],
    ["05", "Where They Touched", "맞닿았던 자리"],
    ["06", "After the Water Left", "물이 간 뒤"],
    ["07", "Where the Water Returned", "물이 돌아온 자리"],
    ["08", "Where It Dried Twice", "두 번 마른 자리"],
    ["09", "Where It Was Touched", "건드린 자리"],
    ["10", "The Terrain After the Hand", "손이 떠난 지형"],
    ["11", "Where the Frost Flowered", "서리가 핀 자리"],
    ["12", "Where the Frost Became Water", "서리가 물이 된 자리"],
    ["13", "Where the Red Settled", "붉은 것이 가라앉은 자리"],
    ["14", "Where the Light Lingered", "빛이 머문 자리"],
    ["15", "Where the Afterimage Slipped", "잔상이 어긋난 자리"],
    ["16", "Where the Light Echoed", "빛이 메아리친 자리"],
    ["17", "Where the Light Erased Itself", "빛이 스스로를 지운 자리"],
    ["18", "Where the Rift Became Light", "틈이 빛이 된 자리"],
    ["19", "Where the Light Overflowed", "빛이 넘쳐 흐른 자리"],
    ["20", "Where the Light Cooled", "빛이 식은 자리"],
    ["21", "Grain Left on the Ash", "재 위에 남은 결"],
    ["22", "What Grew Beneath the Ash", "재 아래서 자란 것"],
    ["23", "Where the Jade Met the Wind", "비취가 바람을 만난 자리"],
    ["24", "What the Wind Left Behind", "바람이 남긴 것"],
    ["25", "Where the Sunken Sky Reflected", "가라앉은 하늘이 비친 자리"],
    ["26", "Where the Depth Turned Over", "물밑이 뒤집힌 자리"],
    ["27", "The Rings Left by the Eddy", "소용돌이가 남긴 고리"],
    ["28", "After the Nodes Cooled", "결절이 식은 뒤"],
    ["29", "Where the Constellation Folded", "별자리가 접힌 자리"],
    ["30", "Where the Light Folded Into Itself", "빛이 제 안에 접힌 자리"],
    ["31", "First Breath After the Fold", "접힌 뒤의 첫 숨"],
    ["32", "Grain Touched by Breath", "숨이 닿은 결"],
    ["33", "Where the Breath Became Colour", "숨이 색이 된 자리"],
    ["34", "Where the Colour Turns", "색이 도는 자리"],
    ["35", "Where the Breath Pooled", "숨이 고인 틈"],
    ["36", "The Line That Crossed the Night", "밤을 건넌 선"],
    ["37", "Density of Silence", "침묵의 밀도"],
    ["38", "Where Two Waves Passed", "두 물결이 비껴간 자리"],
    ["39", "Temperature Before the Fold", "접히기 전의 온도"],
    ["40", "Strata Where Light Rested", "빛이 머문 지층"],
    ["41", "Breath Without Edge", "경계 없는 호흡"],
    ["42", "The Angle the Red Thread Remembers", "붉은 실이 기억하는 각도"],
    ["43", "Lattice Beneath Dark Water", "검은 수면 아래의 격자"],
    ["44", "Reverberation After Light", "빛이 떠난 뒤의 잔향"],
    ["45", "Paper Left by Sound", "소리가 남긴 종이"],
    ["46", "Architecture of Passed Light", "빛이 지나간 뼈대"],
    ["47", "Arc Left by Folded Time", "접힌 시간이 남긴 호"],
    ["48", "Chamber of Unwritten Resonance", "지워지지 않은 울림의 방"],
    ["49", "Lattice Where Infinity Folded", "무한을 접은 빛의 격자"],
    ["50", "Invisible Pillars and Strata of Light", "보이지 않는 기둥과 빛의 지층"],
    ["51", "Interference Before Touch", "닿기 직전의 간섭"],
    ["52", "Coordinates Left by Darkness", "어둠이 남긴 좌표"],
    ["53", "Night Between Two Sheets", "겹쳐진 종이 사이의 밤"],
    ["54", "The Depth Where Light Gathers", "빛이 모이는 깊이"],
    ["55", "The Ridge Where Silence Settles", "침묵이 가라앉는 능선"],
    ["56", "The Peaks Where Pull Rises", "끌림이 세운 봉우리"],
    ["57", "The Thickness Where Light Overlaps", "빛이 겹치는 두께"],
    ["58", "The Hexagons Where Warmth Rises", "온기가 오르는 육각형"],
    ["59", "The Glass Where Frost Remembers", "서리가 기억하는 유리창"],
    ["60", "The White Rings Left by Drying", "마르며 쌓인 흰 자리"],
    ["61", "Rust Along the Rain-Touched Sill", "비가 스친 창틀의 녹"],
    ["62", "Soot Along the Plaster Ceiling", "연기가 남긴 천장"],
    ["63", "The Skin on a Cooling Copper Pot", "식어 가는 구리 냄비의 껍질"],
    ["64", "First Tendril Over the Fallen Wall", "무너진 담벼락 위의 첫 덩굴"],
    ["65", "Light Inside the Keyhole", "열쇠 구멍 안쪽의 빛"],
    ["66", "Rotation Beneath Still Water", "고요한 수면 아래의 회전"],
    ["67", "Unfolded Pleats of Light", "접히지 않는 빛의 주름"],
    ["68", "Resonance Between Two Panes", "두 유리판 사이의 공명"],
    ["69", "The Cloth of Light Bent by Weight", "무게가 굽힌 빛의 천"],
    ["70", "The Bands of Light Turned by Curvature", "곡률이 돌려놓은 빛의 띠"],
    ["71", "The Bundle of Light Bent by Time", "시간이 굽힌 빛의 다발"],
    ["72", "Light Between Two Warped Mirrors", "뒤틀린 두 거울 사이의 빛"],
    ["73", "Standing Waves on a Breathing Plate", "숨 쉬는 판 위의 정상파"],
    ["74", "Where Two Resonant Rings Meet", "두 겹의 울림테가 만나는 자리"],
    ["75", "Knots of Three Strings", "세 현의 매듭"],
    ["76", "Across the Column of Air", "공기 기둥을 건너는 울림"],
    ["77", "Two Pendulums on a Shared Beam", "같은 들보에 매달린 두 추"],
    ["78", "Where the Empty Site Shines", "빈칸이 빛나는 자리"],
    ["79", "What the Room Said Instead", "방이 대신 말한 것"],
    ["80", "Where the Pattern Began Itself", "무늬가 스스로 시작된 자리"],
    ["81", "The Page Where Only One Line Makes Sense", "한 줄만 말이 되는 쪽"],
    ["82", "Where a Single Line Touches Itself", "한 줄이 스스로를 스친 자리"],
    ["83", "Toward the Most Numerous", "가장 많은 쪽으로"],
    ["84", "An Arrow That Remembers Only One Step", "한 칸만 기억하는 화살"],
    ["85", "An Arrow That Passes Three Gates", "세 개의 문을 지나는 화살"],
    ["86", "An Arrow That Splits in Two", "두 갈래로 갈라지는 화살"],
    ["87", "Where Three Contests Come Full Circle", "세 가지 겨룸이 한 바퀴 도는 자리"],
    ["88", "When Two Memories Contend for One Cue", "두 기억이 하나의 단서를 겨룰 때"],
    ["89", "Unseen, Two Paths Add Up", "보이지 않을 때, 두 길은 서로를 보탠다"],
    ["90", "Where Alignment and Noise Contend", "정렬과 소음이 겨루는 문턱"],
    ["91", "Tenfold, Without Ever Repeating", "반복하지 않아도 열 갈래로 선다"],
    ["92", "Finer the Ruler, Longer the Coast", "작은 자로 잴수록 길어진다"],
    ["93", "The Spiral That Never Closes", "닫히지 않는 나선"],
    ["94", "The Defect Is the Area", "부족한 각이 곧 넓이다"],
    ["95", "The Boundary Sews the Inside", "경계가 안쪽을 꿰맨다"],
    ["96", "At the Threshold the Liar Turns Half", "문턱에서 거짓말은 반이 된다"],
    ["97", "At the Threshold the Word Does Not Compress", "문턱에서 말은 압축되지 않는다"],
    ["98", "The Web Finds Its Way Without a Center", "중앙 없이 길을 찾는 망"],
    ["99", "What Is Piled Becomes a Tree When It Falls", "쌓인 것은 무너질 때 나무가 된다"],
    ["100", "What Touches Reaches the End", "맞닿은 것은 끝까지 이어진다"],
    ["101", "What Remains After Eight Smoothings", "여덟 번 매끄럽게 하면 남는 것"],
    ["102", "Two Rooms That Sound Alike", "같은 소리를 내는 두 방"],
    ["103", "Where the Beat Passed From One to the Next", "박자가 서로에게 옮은 자리"],
    ["104", "The Angle It Breaks", "갈라지는 각"],
    ["105", "The Edge Grows First", "가장자리가 먼저 자란다"],
    ["106", "Diffusion Breaks the Even Plate", "확산이 고른 판을 깬다"],
    ["107", "The Vortices the Flow Left Behind", "지나간 흐름이 남긴 소용돌이"],
    ["108", "The Depth It Cannot Reach", "닿지 못하는 깊이"],
    ["109", "The Probability Beyond the Wall", "벽 너머의 확률"],
    ["110", "Toward the Most Probable", "가장 흔한 쪽으로"],
    ["111", "Twenty-Three Point Four Six Cents", "스물셋 점 사 센트"],
    ["112", "Thirteen Point Four Nanometres", "열세 점 사 나노미터"],
    ["113", "Five Point Two Em", "다섯 점 이 엠"],
    ["114", "One Point One Six Beta A", "일 점 일 육 베타 에이"],
    ["115", "Seventy-Nine Point Six Marangoni", "칠십구 점 육 마랑고니"],
  ];
  let y = 430;
  for (const [n, en, ko] of rows) {
    ctx.fillStyle = rust;
    ctx.font = `400 13.1px ${SANS}`;
    spaced(ctx, n, 88, y, 2);
    ctx.fillStyle = ink;
    ctx.font = `400 13.6px ${SERIF}`;
    ctx.fillText(en, 148, y);
    ctx.fillStyle = soft;
    ctx.font = `400 11.0px ${SERIF}`;
    ctx.textAlign = "right";
    ctx.fillText(ko, 936, y);
    ctx.textAlign = "left";
    ctx.strokeStyle = "rgba(17,16,19,0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(88, y + 9.05); ctx.lineTo(936, y + 9.05); ctx.stroke();
    y += 7.10;
  }

  ctx.fillStyle = soft;
  ctx.font = `400 20px ${SANS}`;
  spaced(ctx, "CODE, TRACES, AND TIME", 88, 1269, 3.4);
  ctx.textAlign = "right";
  ctx.font = `400 22px ${SANS}`;
  spaced(ctx, "@chi.unwritten", 936, 1269, 1.4, "right");
  ctx.textAlign = "left";

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function workLabelTexture(work) {
  const W = 768, H = 400;
  const OW = 512, OH = 267;
  const c = canvas(OW, OH);
  const ctx = c.getContext("2d");
  ctx.scale(OW / W, OH / H);
  ctx.fillStyle = "#f3f0e9";
  ctx.fillRect(0, 0, W, H);
  // faint paper grain
  const r = rng(Number(work.id) * 97 + 3);
  ctx.fillStyle = "rgba(120,112,100,0.05)";
  for (let i = 0; i < 500; i++) ctx.fillRect(r() * W, r() * H, 1.5, 1.5);

  const ink = "#151417";
  const soft = "rgba(21,20,23,0.62)";
  const rust = "#96422d";

  ctx.fillStyle = rust;
  ctx.font = `400 24px ${SANS}`;
  spaced(ctx, work.id, 46, 66, 3);
  ctx.textAlign = "right";
  ctx.fillStyle = soft;
  spaced(ctx, work.year, 722, 66, 3, "right");
  ctx.textAlign = "left";

  ctx.fillStyle = ink;
  ctx.font = `400 44px ${SERIF}`;
  ctx.fillText(work.en, 44, 136);
  ctx.font = `400 32px ${SERIF}`;
  ctx.fillStyle = "rgba(21,20,23,0.86)";
  ctx.fillText(work.ko, 46, 186);

  ctx.strokeStyle = "rgba(21,20,23,0.18)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(46, 214); ctx.lineTo(722, 214); ctx.stroke();

  ctx.fillStyle = soft;
  ctx.font = `400 19px ${SANS}`;
  const medium = work.medium.en + " · " + work.dims.en;
  let lines = wrapLines(ctx, medium, 660);
  let yy = 254;
  for (const ln of lines) { ctx.fillText(ln, 46, yy); yy += 28; }
  ctx.font = `400 19px ${SANS}`;
  lines = wrapLines(ctx, work.medium.ko + " · " + work.dims.ko, 660);
  for (const ln of lines) { ctx.fillText(ln, 46, yy); yy += 28; }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function roomMarkTexture(work, light = false) {
  const W = 768, H = 256;
  const OW = 512, OH = 171;
  const c = canvas(OW, OH);
  const ctx = c.getContext("2d");
  ctx.scale(OW / W, OH / H);
  ctx.clearRect(0, 0, W, H);
  const numC = light ? "rgba(255,206,150,0.95)" : "rgba(150,66,45,0.92)";
  const inkC = light ? "rgba(238,243,255,0.90)" : "rgba(18,17,20,0.82)";
  const softC = light ? "rgba(214,226,250,0.62)" : "rgba(18,17,20,0.60)";
  const ruleC = light ? "rgba(214,226,250,0.28)" : "rgba(18,17,20,0.28)";
  ctx.fillStyle = numC;
  ctx.font = `400 150px ${SERIF}`;
  ctx.fillText(work.id, 6, 176);
  ctx.fillStyle = inkC;
  ctx.font = `400 36px ${SERIF}`;
  ctx.fillText(work.en, 230, 118);
  ctx.fillStyle = softC;
  ctx.font = `400 30px ${SERIF}`;
  ctx.fillText(work.ko, 230, 166);
  ctx.strokeStyle = ruleC;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(230, 196); ctx.lineTo(730, 196); ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function tideMarkTexture() {
  // a faint stain of water that once stood against the wall: a wavy line, and below it the damp
  const W = 1024, H = 160;
  const c = canvas(W, H);
  const ctx = c.getContext("2d");
  const r = rng(131);
  const baseY = H * 0.30;
  const ys = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const t = (x / W) * Math.PI * 2;
    ys[x] = baseY + 5.5 * Math.sin(t * 2 + 0.6) + 2.6 * Math.sin(t * 5 + 2.1) + 1.2 * Math.sin(t * 13 + 0.3) + 0.55 * Math.sin(t * 31 + 1.4);
  }
  const g = ctx.createLinearGradient(0, baseY, 0, H);
  g.addColorStop(0.0, "rgba(48,38,27,0.28)");
  g.addColorStop(0.10, "rgba(52,42,31,0.16)");
  g.addColorStop(0.55, "rgba(56,46,34,0.085)");
  g.addColorStop(1.0, "rgba(60,50,38,0.055)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x < W; x++) ctx.lineTo(x, ys[x]);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  // the line itself — broken into stretches, thicker and thinner
  let x = 0;
  while (x < W) {
    const len = 36 + r() * 210;
    if (r() > 0.28) {
      ctx.strokeStyle = `rgba(40,31,22,${(0.28 + r() * 0.22).toFixed(3)})`;
      ctx.lineWidth = 1.5 + r() * 2.0;
      ctx.beginPath();
      for (let k = 0; k <= len; k += 4) {
        const xx = (x + k) % W;
        const yy = ys[Math.floor(xx) % W] + (r() - 0.5) * 0.8;
        if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    }
    x += len;
  }

  // a few faint runs below the line, where the water slid down
  for (let i = 0; i < 14; i++) {
    const x0 = r() * W, wd = 4 + r() * 18, hh = 20 + r() * 74;
    const gg = ctx.createLinearGradient(0, baseY, 0, baseY + hh);
    gg.addColorStop(0, "rgba(46,36,26,0.11)");
    gg.addColorStop(1, "rgba(46,36,26,0)");
    ctx.fillStyle = gg;
    ctx.fillRect(x0, baseY + 2, wd, hh);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function secondWaterlineTexture() {
  // 잔물이 한 번 더 높이까지 찼던 자리 — 첫 물결 자국보다 높고 가는 선
  const W = 1024, H = 128;
  const c = canvas(W, H);
  const ctx = c.getContext("2d");
  const r = rng(197);
  const baseY = H * 0.22;
  const ys = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const t = (x / W) * Math.PI * 2;
    ys[x] = baseY + 4.0 * Math.sin(t * 2 + 1.7) + 2.1 * Math.sin(t * 5 + 0.4) + 1.0 * Math.sin(t * 13 + 2.6) + 0.48 * Math.sin(t * 31 + 0.9);
  }
  const g = ctx.createLinearGradient(0, baseY, 0, H);
  g.addColorStop(0.0, "rgba(52,44,33,0.110)");
  g.addColorStop(0.30, "rgba(56,47,35,0.045)");
  g.addColorStop(1.0, "rgba(60,50,38,0.0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x < W; x++) ctx.lineTo(x, ys[x]);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  let x = 0;
  while (x < W) {
    const len = 50 + r() * 260;
    if (r() > 0.34) {
      ctx.strokeStyle = `rgba(42,35,27,${(0.24 + r() * 0.20).toFixed(3)})`;
      ctx.lineWidth = 0.9 + r() * 1.2;
      ctx.beginPath();
      for (let k = 0; k <= len; k += 4) {
        const xx = (x + k) % W;
        const yy = ys[Math.floor(xx) % W] + (r() - 0.5) * 0.7;
        if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    }
    x += len;
  }
  // 작은 방울들이 선 위에 맺힌 자리
  for (let i = 0; i < 9; i++) {
    const bx = r() * W, by = ys[Math.floor(bx) % W] + (r() - 0.5) * 2.0, br = 1.6 + r() * 2.6;
    ctx.strokeStyle = "rgba(68,52,58,0.30)";
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function doubleBorderTexture() {
  // 이중 테두리 — 물이 마지막으로 멈춘 자리에 나란히 굳은 두 줄, 그 사이의 고랑은 맑다
  const W = 1024, H = 128;
  const c = canvas(W, H);
  const ctx = c.getContext("2d");
  const r = rng(211);
  const ys1 = new Float32Array(W), ys2 = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const t = (x / W) * Math.PI * 2;
    ys1[x] = H * 0.30 + 2.6 * Math.sin(t * 2 + 0.7) + 1.5 * Math.sin(t * 5 + 2.2) + 0.7 * Math.sin(t * 13 + 1.1) + 0.35 * Math.sin(t * 29 + 0.4);
    ys2[x] = H * 0.70 + 2.2 * Math.sin(t * 2 + 1.9) + 1.2 * Math.sin(t * 4 + 0.3) + 0.6 * Math.sin(t * 11 + 2.8) + 0.3 * Math.sin(t * 27 + 1.6);
  }
  // outer line — a little darker, almost unbroken
  ctx.lineWidth = 1.8;
  for (let x = 0; x < W; x += 2) {
    const br = 0.5 + 0.5 * Math.sin(x * 0.06 + Math.sin(x * 0.017) * 3.0);
    if (br < 0.10) continue;
    ctx.strokeStyle = `rgba(44,38,31,${(0.34 + 0.10 * br).toFixed(3)})`;
    ctx.beginPath(); ctx.moveTo(x, ys1[x]); ctx.lineTo(x + 2, ys1[Math.min(W - 1, x + 2)]); ctx.stroke();
  }
  // inner companion — finer, broken here and there
  ctx.lineWidth = 1.1;
  let x = 0;
  while (x < W) {
    const len = 30 + r() * 180;
    if (r() > 0.30) {
      ctx.strokeStyle = `rgba(50,44,36,${(0.18 + r() * 0.08).toFixed(3)})`;
      ctx.beginPath();
      for (let k = 0; k <= len; k += 3) {
        const xx = Math.min(W - 1, x + k);
        if (k === 0) ctx.moveTo(xx, ys2[Math.floor(xx)]); else ctx.lineTo(xx, ys2[Math.floor(xx)]);
      }
      ctx.stroke();
    }
    x += len;
  }
  // a few tiny dried droplets clinging to the outer line
  for (let i = 0; i < 14; i++) {
    const bx = r() * W, by = ys1[Math.floor(bx)] + (r() - 0.5) * 5.0, br = 1.2 + r() * 2.2;
    ctx.strokeStyle = "rgba(60,48,46,0.26)";
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function glowTexture() {
  const S = 128;
  const c = canvas(S, S);
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, "rgba(255,255,255,0.85)");
  g.addColorStop(0.45, "rgba(255,255,255,0.22)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* --------------------------------------------------------------- export */

export function createTextures(renderer) {
  const t = {};

  t.courtConcrete = surfaceTexture(renderer, {
    seed: 11, base: "rgb(168,161,150)", light: "208,199,185", dark: "112,105,95",
    mottles: 110, mottleAlpha: 0.07, seams: true, seamsPer: 2, verticalSeams: true,
    tieHoles: 2, grain: 7,
  });

  t.darkConcrete = surfaceTexture(renderer, {
    seed: 23, base: "rgb(104,100,94)", light: "138,133,124", dark: "62,60,56",
    mottles: 120, mottleAlpha: 0.075, seams: true, seamsPer: 2, verticalSeams: true,
    tieHoles: 2, grain: 7,
  });

  t.lightConcrete = surfaceTexture(renderer, {
    seed: 31, base: "rgb(184,179,169)", light: "216,210,199", dark: "128,122,112",
    mottles: 70, mottleAlpha: 0.05, seams: true, seamsPer: 2, verticalSeams: false,
    tieHoles: 0, grain: 5,
  });

  t.plasterLight = surfaceTexture(renderer, {
    seed: 41, base: "rgb(206,204,197)", light: "232,230,224", dark: "168,165,157",
    mottles: 70, mottleAlpha: 0.045, streaks: 60, grain: 4,
  });

  t.plasterWarm = surfaceTexture(renderer, {
    seed: 43, base: "rgb(156,150,139)", light: "184,177,164", dark: "118,112,102",
    mottles: 90, mottleAlpha: 0.06, streaks: 80, grain: 6,
  });

  t.blackWall = surfaceTexture(renderer, {
    seed: 53, base: "rgb(28,28,30)", light: "44,44,47", dark: "14,14,15",
    mottles: 60, mottleAlpha: 0.05, streak: 0, grain: 3,
  });

  t.floorDark = surfaceTexture(renderer, {
    seed: 61, base: "rgb(58,58,61)", light: "90,90,95", dark: "34,34,37",
    mottles: 100, mottleAlpha: 0.07, tiles: 2, tileColor: "rgba(0,0,0,0.20)", grain: 7,
  });

  t.floorCourt = surfaceTexture(renderer, {
    seed: 67, base: "rgb(178,171,158)", light: "204,197,183", dark: "140,134,122",
    mottles: 90, mottleAlpha: 0.06, tiles: 2, tileColor: "rgba(70,62,52,0.20)", grain: 6,
  });

  t.floorTerrazzo = surfaceTexture(renderer, {
    seed: 71, base: "rgb(196,195,190)", light: "226,225,221", dark: "130,130,132",
    mottles: 120, mottleAlpha: 0.07, tiles: 4, tileColor: "rgba(80,82,84,0.10)", grain: 5,
  });

  t.floorWarm = surfaceTexture(renderer, {
    seed: 79, base: "rgb(112,107,98)", light: "146,140,128", dark: "76,72,66",
    mottles: 90, mottleAlpha: 0.07, tiles: 2, tileColor: "rgba(0,0,0,0.22)", grain: 6,
  });

  t.floorPale = surfaceTexture(renderer, {
    seed: 83, base: "rgb(190,186,177)", light: "218,214,205", dark: "146,142,134",
    mottles: 90, mottleAlpha: 0.055, tiles: 2, tileColor: "rgba(72,66,58,0.14)", grain: 5,
  });

  t.floorDry = surfaceTexture(renderer, {
    seed: 89, base: "rgb(122,112,98)", light: "152,140,122", dark: "80,72,60",
    mottles: 120, mottleAlpha: 0.085, tiles: 2, tileColor: "rgba(30,24,16,0.26)",
    crackle: 46, crackColor: "26,20,14", grain: 6,
  });

  t.tideMark = tideMarkTexture();
  t.secondLine = secondWaterlineTexture();

  // room 08 — two days dry: a pale paper floor, a dark ceiling cracked into pale seams, a double border line
  t.floorPaper = surfaceTexture(renderer, {
    seed: 97, base: "rgb(204,198,186)", light: "230,226,216", dark: "168,162,150",
    mottles: 80, mottleAlpha: 0.04, streaks: 40, grain: 5,
  });

  t.ceilCracked = surfaceTexture(renderer, {
    seed: 101, base: "rgb(58,56,53)", light: "84,81,77", dark: "30,29,28",
    mottles: 70, mottleAlpha: 0.06, crackle: 74, crackColor: "198,192,180", grain: 4,
  });

  t.doubleLine = doubleBorderTexture();

  // room 11 — first frost: a cool pale ground, the terraced sheet covered in rime
  t.floorFrost = surfaceTexture(renderer, {
    seed: 107, base: "rgb(206,212,218)", light: "234,239,244", dark: "166,176,188",
    mottles: 90, mottleAlpha: 0.045, streaks: 50, grain: 5,
  });

  // room 13 — the water gone: the terraced ground under a deeper, drier sun
  t.floorSettled = surfaceTexture(renderer, {
    seed: 113, base: "rgb(214,209,199)", light: "238,234,225", dark: "178,172,160",
    mottles: 90, mottleAlpha: 0.045, streaks: 50, grain: 5,
  });

  t.luminous = luminousTexture();
  t.titleWall = titleWallTexture();
  t.glow = glowTexture();
  t.env = environmentTexture(renderer);

  return t;
}

export function createMaterials(renderer, t) {
  const std = (map, o) => new THREE.MeshStandardMaterial(Object.assign({
    map, roughness: 0.62, metalness: 0.0, envMapIntensity: 0.35,
  }, o));

  const m = {};

  m.courtWall = std(t.courtConcrete, { roughness: 0.58, envMapIntensity: 0.4 });
  m.courtWallDark = std(t.courtConcrete, { color: 0x8f8b84, roughness: 0.6, envMapIntensity: 0.3 });
  m.darkWall = std(t.darkConcrete, { roughness: 0.55, envMapIntensity: 0.35 });
  m.corridorWall = std(t.darkConcrete, { color: 0x6d6963, roughness: 0.5, envMapIntensity: 0.3 });
  m.lightWall = std(t.plasterLight, { roughness: 0.86, envMapIntensity: 0.25 });
  m.warmWall = std(t.plasterWarm, { roughness: 0.82, envMapIntensity: 0.25 });
  m.blackWall = std(t.blackWall, { roughness: 0.92, envMapIntensity: 0.08 });
  m.linkWall = std(t.darkConcrete, { color: 0x77736c, roughness: 0.58, envMapIntensity: 0.3 });

  m.floorDark = std(t.floorDark, { roughness: 0.34, metalness: 0.08, envMapIntensity: 0.65 });
  m.floorCourt = std(t.floorCourt, { roughness: 0.5, metalness: 0.02, envMapIntensity: 0.45 });
  m.floorTerrazzo = std(t.floorTerrazzo, { roughness: 0.38, metalness: 0.03, envMapIntensity: 0.55 });
  m.floorWarm = std(t.floorWarm, { roughness: 0.4, metalness: 0.05, envMapIntensity: 0.55 });
  m.floorBlack = std(t.darkConcrete, { color: 0x3a3a3e, roughness: 0.4, metalness: 0.08, envMapIntensity: 0.4 });
  m.floorCorridor = std(t.floorDark, { color: 0xb8b6b4, roughness: 0.3, metalness: 0.1, envMapIntensity: 0.7 });
  m.floorPale = std(t.floorPale, { roughness: 0.44, metalness: 0.03, envMapIntensity: 0.5 });
  m.floorDry = std(t.floorDry, { roughness: 0.54, metalness: 0.02, envMapIntensity: 0.42 });
  m.tideMark = new THREE.MeshBasicMaterial({ map: t.tideMark, transparent: true, depthWrite: false, toneMapped: true, side: THREE.FrontSide });
  m.secondLine = new THREE.MeshBasicMaterial({ map: t.secondLine, transparent: true, depthWrite: false, toneMapped: true, side: THREE.FrontSide, opacity: 0.9 });
  m.floorPaper = std(t.floorPaper, { roughness: 0.92, metalness: 0.0, envMapIntensity: 0.16 });
  m.ceilCracked = std(t.ceilCracked, { roughness: 0.9, metalness: 0.0, envMapIntensity: 0.10 });
  m.doubleLine = new THREE.MeshBasicMaterial({ map: t.doubleLine, transparent: true, depthWrite: false, toneMapped: true, side: THREE.FrontSide, opacity: 0.95 });
  m.floorFrost = std(t.floorFrost, { roughness: 0.88, metalness: 0.0, envMapIntensity: 0.2 });
  m.floorSettled = std(t.floorSettled, { roughness: 0.9, metalness: 0.0, envMapIntensity: 0.18 });
  m.bladeLight = new THREE.MeshBasicMaterial({ color: 0xcfe0ff, toneMapped: false, side: THREE.DoubleSide });
  m.bladeWarm = new THREE.MeshBasicMaterial({ color: 0xffe2b4, toneMapped: false, side: THREE.DoubleSide });
  m.bladeEcho = new THREE.MeshBasicMaterial({ color: 0x6d86b8, toneMapped: false, side: THREE.DoubleSide });
  m.mirrorSteel = new THREE.MeshStandardMaterial({ color: 0x5d6a82, roughness: 0.16, metalness: 0.94, envMapIntensity: 0.55 });
  m.bladeAmber = new THREE.MeshBasicMaterial({ color: 0xffdca8, toneMapped: false, side: THREE.DoubleSide });
  m.bladePearl = new THREE.MeshBasicMaterial({ color: 0xf7f1de, toneMapped: false, side: THREE.DoubleSide });
  m.bladeLilac = new THREE.MeshBasicMaterial({ color: 0xe6c4dc, toneMapped: false, side: THREE.DoubleSide });
  m.bladeSlate = new THREE.MeshBasicMaterial({ color: 0x9fb8cc, toneMapped: false, side: THREE.DoubleSide });
  m.bladeGold = new THREE.MeshBasicMaterial({ color: 0xd8b070, toneMapped: false, side: THREE.DoubleSide });
  m.bladeAsh = new THREE.MeshBasicMaterial({ color: 0xc4d2de, toneMapped: false, side: THREE.DoubleSide });
  m.bladeRime = new THREE.MeshBasicMaterial({ color: 0xeaf3fa, toneMapped: false, side: THREE.DoubleSide });
  m.bladeJade = new THREE.MeshBasicMaterial({ color: 0x4fbf9f, toneMapped: false, side: THREE.DoubleSide });

  m.frame = new THREE.MeshStandardMaterial({ color: 0x1b1a1a, roughness: 0.42, metalness: 0.55, envMapIntensity: 0.6 });
  m.bench = std(t.darkConcrete, { color: 0x8a8782, roughness: 0.55, envMapIntensity: 0.4 });
  m.panelFrosted = new THREE.MeshBasicMaterial({ map: t.luminous, toneMapped: false });
  m.skyStrip = new THREE.MeshBasicMaterial({ color: 0xfff7ea, toneMapped: false, side: THREE.DoubleSide });
  m.baseLight = new THREE.MeshBasicMaterial({ color: 0xfff1dc, toneMapped: false, side: THREE.DoubleSide });
  m.titleWall = new THREE.MeshBasicMaterial({ map: t.titleWall, transparent: true, depthWrite: false, toneMapped: true, side: THREE.FrontSide });
  m.glowSprite = new THREE.SpriteMaterial({ map: t.glow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });

  return m;
}

export function makeLabelTexture(work) { return workLabelTexture(work); }
export function makeRoomMarkTexture(work, light) { return roomMarkTexture(work, light); }
