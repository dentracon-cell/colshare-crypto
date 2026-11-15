// A specimen passport data page, drawn in the browser for the safe-copy tool's "Try with a specimen"
// (./pagina-copie.ts): a careful visitor sees the black boxes and the marking before choosing a photo of their own ID.
// Drawn, not fetched: the tool makes no request after it loads. Made up, as the specimen papers of the homepage
// (./site-acasa.ts): the state of Utopia (ICAO 9303's own specimen code, UTO), Anna Maria Example, SPECIMEN across it.
// ICAO proportions (125 × 88 mm), the photo and the <<< lines where ./copie-sigura.ts and the tool's switches expect.

/** ICAO 9303 check digit: weights 7, 3, 1 over digits, letters (A = 10) and fillers (0). */
export function cifraControl(s: string): string {
  let suma = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const v = c === "<" ? 0 : c >= "0" && c <= "9" ? Number(c) : c.charCodeAt(0) - 55;
    suma += v * [7, 3, 1][i % 3];
  }
  return String(suma % 10);
}

export const SPECIMEN_ACT = { stat: "UTO", nume: "EXAMPLE", prenume: "ANNA MARIA", numar: "T22000129", nascut: "900812", sex: "F", expira: "310101" };

/** The two <<< lines of the specimen, 44 characters each, with their check digits. */
export function mrzSpecimen(): [string, string] {
  const x = SPECIMEN_ACT;
  const unu = `P<${x.stat}${x.nume}<<${x.prenume.replace(/ /g, "<")}`.padEnd(44, "<");
  const numar = x.numar + cifraControl(x.numar), nascut = x.nascut + cifraControl(x.nascut), expira = x.expira + cifraControl(x.expira);
  const personal = "<".repeat(14) + cifraControl("<".repeat(14));
  const doi = `${numar}${x.stat}${nascut}${x.sex}${expira}${personal}`;
  return [unu, doi + cifraControl(numar + nascut + expira + personal)];
}

const zi = (aallzz: string, secol: string) => `${aallzz.slice(4)}.${aallzz.slice(2, 4)}.${secol}${aallzz.slice(0, 2)}`;

/** The specimen page on a canvas of 1250 × 880. */
export function deseneazaSpecimen(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 1250;
  c.height = 880;
  const g = c.getContext("2d")!;
  const x = SPECIMEN_ACT;
  g.fillStyle = "#ece7da";
  g.fillRect(0, 0, c.width, c.height);
  // A security print: fine waves across the page.
  g.strokeStyle = "rgba(46, 94, 110, 0.13)";
  g.lineWidth = 1.5;
  for (let y = -40; y < c.height + 40; y += 22) {
    g.beginPath();
    for (let px = 0; px <= c.width; px += 10) g.lineTo(px, y + Math.sin(px / 46 + y / 60) * 12);
    g.stroke();
  }
  g.textBaseline = "alphabetic";
  g.fillStyle = "#1d3a45";
  g.font = "700 40px Arial, Helvetica, sans-serif";
  g.fillText("PASSPORT", 50, 82);
  g.font = "400 30px Arial, Helvetica, sans-serif";
  g.fillText("UTOPIA", 280, 82);
  // In the middle: the copy's own label takes the top right corner.
  g.textAlign = "center";
  g.fillStyle = "#a3352b";
  g.font = "700 40px Arial, Helvetica, sans-serif";
  g.fillText("SPECIMEN", 700, 82);
  g.textAlign = "left";
  // The photo: a plain silhouette, where a data page has it.
  const f = { x: 50, y: 150, w: 320, h: 430 };
  g.fillStyle = "#cfd6d6";
  g.fillRect(f.x, f.y, f.w, f.h);
  g.fillStyle = "#8d9a9c";
  g.beginPath();
  g.arc(f.x + f.w / 2, f.y + 165, 78, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(f.x + f.w / 2, f.y + f.h + 20, 150, 170, 0, Math.PI, 0);
  g.fill();
  // The fields.
  const camp = (eticheta: string, valoare: string, px: number, py: number, mare = false) => {
    g.fillStyle = "#5c6b70";
    g.font = "400 20px Arial, Helvetica, sans-serif";
    g.fillText(eticheta, px, py);
    g.fillStyle = "#14181a";
    g.font = `700 ${mare ? 40 : 32}px Arial, Helvetica, sans-serif`;
    g.fillText(valoare, px, py + (mare ? 44 : 38));
  };
  camp("Type", "P", 420, 170);
  camp("Code", x.stat, 560, 170);
  camp("Passport no.", x.numar, 800, 170);
  camp("Surname", x.nume, 420, 270, true);
  camp("Given names", x.prenume, 420, 370, true);
  camp("Nationality", "UTOPIAN", 420, 470);
  camp("Date of birth", zi(x.nascut, "19"), 800, 470);
  camp("Sex", x.sex, 420, 560);
  camp("Date of expiry", zi(x.expira, "20"), 800, 560);
  // SPECIMEN once more across the fields, as on a state's own sample.
  g.save();
  g.translate(800, 400);
  g.rotate(-0.32);
  g.textAlign = "center";
  g.fillStyle = "rgba(163, 53, 43, 0.16)";
  g.font = "700 150px Arial, Helvetica, sans-serif";
  g.fillText("SPECIMEN", 0, 50);
  g.restore();
  // The <<< lines, in the bottom band.
  g.fillStyle = "#14181a";
  g.font = '400 39px "Courier New", Courier, monospace';
  const [unu, doi] = mrzSpecimen();
  [unu, doi].forEach((rand, i) => {
    const pas = (c.width - 100) / 44;
    for (let k = 0; k < rand.length; k++) g.fillText(rand[k], 50 + k * pas, 740 + i * 72);
  });
  return c;
}
