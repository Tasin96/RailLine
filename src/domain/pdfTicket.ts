import { formatMoney } from "./pricing";

export interface TicketPdfData {
  pnr: string;
  status: string;
  trainName: string;
  trainNumber: string;
  journeyDate: string;
  departureTime: string;
  fromStation: string;
  toStation: string;
  boardingStation: string;
  seatClass: string;
  baseFareMinor: number;
  vatMinor: number;
  serviceChargeMinor: number;
  totalMinor: number;
  currency: string;
  issuedAt: string;
  passengers: Array<{
    fullName: string;
    passengerType: string;
    coachCode: string;
    seatLabel: string;
  }>;
}

function escapePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/**
 * Generates a self-contained single-page PDF 1.4 e-ticket document in memory.
 */
export function generateTicketPdfBytes(data: TicketPdfData): Uint8Array {
  const lines: Array<{ text: string; size: number; bold?: boolean }> = [
    { text: "RAILLINE E-TICKET / ELECTRONIC RESERVATION SLIP", size: 15, bold: true },
    { text: `PNR: ${data.pnr}    Status: ${data.status.toUpperCase()}`, size: 12, bold: true },
    { text: "----------------------------------------------------------------------", size: 10 },
    { text: `Train: ${data.trainName} (${data.trainNumber})`, size: 11, bold: true },
    { text: `Journey Date: ${data.journeyDate}    Departure: ${data.departureTime}`, size: 11 },
    { text: `Route: ${data.fromStation} -> ${data.toStation}`, size: 11 },
    { text: `Boarding Station: ${data.boardingStation}    Class: ${data.seatClass}`, size: 11 },
    { text: "----------------------------------------------------------------------", size: 10 },
    { text: "PASSENGER & SEAT MANIFEST", size: 11, bold: true },
    ...data.passengers.map(
      (p, idx) =>
        `${idx + 1}. ${p.fullName} (${p.passengerType.toUpperCase()})  -  Coach ${p.coachCode}, Seat ${p.seatLabel}`
    ).map((text) => ({ text, size: 10 })),
    { text: "----------------------------------------------------------------------", size: 10 },
    { text: `Base Fare: ${formatMoney(data.baseFareMinor, data.currency)}`, size: 10 },
    { text: `VAT (15%): ${formatMoney(data.vatMinor, data.currency)}`, size: 10 },
    { text: `Service Charge (non-refundable): ${formatMoney(data.serviceChargeMinor, data.currency)}`, size: 10 },
    { text: `Total Paid: ${formatMoney(data.totalMinor, data.currency)}`, size: 12, bold: true },
    { text: "----------------------------------------------------------------------", size: 10 },
    { text: `Issued At (UTC): ${data.issuedAt}`, size: 9 },
    { text: "Carry valid government/photo ID matching passenger manifest during travel.", size: 9 },
  ];

  const streamOps: string[] = ["BT", "50 760 Td", "18 TL"];
  for (const line of lines) {
    const fontKey = line.bold ? "/F2" : "/F1";
    streamOps.push(`${fontKey} ${line.size} Tf`);
    streamOps.push(`(${escapePdfText(line.text)}) Tj`);
    streamOps.push("T*");
  }
  streamOps.push("ET");
  const contentStream = streamOps.join("\n");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream, "utf8")} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
  ];

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, "utf8"));
    body += obj;
  }

  const xrefOffset = Buffer.byteLength(body, "utf8");
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new Uint8Array(Buffer.from(body + xref + trailer, "utf8"));
}
