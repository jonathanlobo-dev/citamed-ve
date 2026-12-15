/**
 * SalaPlanta: planta de la sala de espera virtual de CitaMed (diseño REV1 de Nacho, 15/12/2026).
 * Componente sin dependencias: solo React + SVG. Colores del BrandBoard REV1.
 *
 * Uso:
 *   <SalaPlanta
 *     totalSillas={20}
 *     miSilla={1}                 // silla del paciente que mira (omitir en la vista del médico)
 *     ocupadas={[2, 3, 4, 5]}      // sillas con otros pacientes
 *     estadoMedico="cerrado"       // "cerrado" | "atendiendo" | "pausa"
 *     llamado={false}              // true = «¡Es tu turno!»: se abre la puerta y el paciente camina
 *     nombreMedico="Dr. Salas"
 *   />
 */


const C = {
  piso: "#0F3354", linea: "#164266", borde: "#00BFA6", marco: "#061829",
  turquesa: "#00BFA6", turquesaOsc: "#0F9C88", ocupada: "#2C5F8A", ocupadaOsc: "#1F4C73",
  persona: "#CBD5E1", naranja: "#FB8C00", azul: "#0B2D4A", recepcion: "#1A4D7A",
};
const ESTADO = {
  cerrado: { color: "#F59E0B", texto: "El médico aún no abre" },
  atendiendo: { color: "#10B981", texto: "Atendiendo" },
  pausa: { color: "#F59E0B", texto: "Atención en pausa" },
};

const COLS = [18, 78, 155, 215, 275]; // 5 sillas por fila; pasillo entre la 2.ª y la 3.ª
const FILA0 = 140, PASO_FILA = 66, ANCHO = 350;

function Persona({ x, y, color }) {
  return (<g><circle cx={x + 20} cy={y + 4} r={6.5} fill={color} />
    <path d={`M${x + 9} ${y + 18} q11 -13 22 0 v4 h-22z`} fill={color} /></g>);
}

function Silla({ x, y, n, tipo }) {
  const num = String(n).padStart(2, "0");
  if (tipo === "libre") {
    const s = "rgba(255,255,255,.28)";
    return (<g>
      <rect x={x + 4} y={y} width={32} height={12} rx={5} fill="none" stroke={s} strokeWidth={1.6} />
      <rect x={x + 2} y={y + 12} width={36} height={20} rx={6} fill="none" stroke={s} strokeWidth={1.6} />
      <text x={x + 20} y={y + 27} textAnchor="middle" fontSize={10} fontWeight={700} fill="rgba(255,255,255,.4)">{num}</text>
    </g>);
  }
  const yo = tipo === "yo";
  const c1 = yo ? C.turquesa : C.ocupada, c2 = yo ? C.turquesaOsc : C.ocupadaOsc;
  return (<g>
    {yo && <circle cx={x + 20} cy={y + 16} r={30} fill="url(#sp-glow)" />}
    <rect x={x + 4} y={y} width={32} height={14} rx={6} fill={c2} />
    <rect x={x} y={y + 12} width={6} height={18} rx={3} fill={c2} />
    <rect x={x + 34} y={y + 12} width={6} height={18} rx={3} fill={c2} />
    <rect x={x + 4} y={y + 13} width={32} height={19} rx={6} fill={c1} />
    <Persona x={x} y={y} color={yo ? "#fff" : C.persona} />
    <text x={x + 20} y={y + 30} textAnchor="middle" fontSize={9} fontWeight={800}
      fill={yo ? C.marco : "rgba(255,255,255,.75)"}>{num}</text>
    {yo && (<g>
      <rect x={x + 3} y={y - 26} width={34} height={18} rx={9} fill={C.naranja} />
      <path d={`M${x + 16} ${y - 8} l4 5 l4 -5z`} fill={C.naranja} />
      <text x={x + 20} y={y - 13} textAnchor="middle" fontSize={10} fontWeight={900} fill={C.marco}>TÚ</text>
    </g>)}
  </g>);
}

function Mata({ x, y }) {
  const hojas = [[-5, -4, -30], [5, -4, 30], [0, -7, 90], [-6, 3, 20], [6, 3, -20], [0, 2, 0]];
  return (<g><circle cx={x} cy={y} r={11} fill="#0E3A2F" />
    {hojas.map(([dx, dy, a], i) => (<ellipse key={i} cx={x + dx} cy={y + dy} rx={6} ry={3.2} fill="#10B981"
      transform={`rotate(${a} ${x + dx} ${y + dy})`} />))}</g>);
}

export default function SalaPlanta({
  totalSillas = 20, miSilla, ocupadas = [], estadoMedico = "cerrado",
  llamado = false, nombreMedico = "", className,
}) {
  const filas = Math.ceil(totalSillas / 5);
  const alto = FILA0 + filas * PASO_FILA + 70;
  const pos = (n) => ({ x: COLS[(n - 1) % 5], y: FILA0 + Math.floor((n - 1) / 5) * PASO_FILA });
  const est = llamado ? { color: "#10B981", texto: "Te está esperando" } : ESTADO[estadoMedico];
  const yo = miSilla ? pos(miSilla) : null;
  const puertaX = 175, puertaY = 100;

  return (
    <svg viewBox={`0 0 ${ANCHO} ${alto}`} width="100%" role="img" className={className}
      aria-label={miSilla ? `Sala de espera. Tu silla es la ${miSilla}. ${est.texto}.` : `Sala de espera. ${est.texto}.`}
      style={{ display: "block", fontFamily: "Inter, system-ui, sans-serif" }}>
      <defs>
        <radialGradient id="sp-glow"><stop offset="0" stopColor={C.turquesa} stopOpacity={0.55} /><stop offset="1" stopColor={C.turquesa} stopOpacity={0} /></radialGradient>
        <pattern id="sp-piso" width={22} height={22} patternUnits="userSpaceOnUse"><rect width={22} height={22} fill={C.piso} /><path d="M22 0H0V22" fill="none" stroke={C.linea} /></pattern>
        <linearGradient id="sp-cons" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E8F5F3" /><stop offset="1" stopColor="#D5ECE8" /></linearGradient>
      </defs>
      <rect x={2} y={2} width={ANCHO - 4} height={alto - 4} rx={20} fill="url(#sp-piso)" stroke={C.borde} strokeOpacity={0.5} strokeWidth={2} />

      {/* Camino del paciente hasta la puerta */}
      {yo && !llamado && (<path d={`M${yo.x + 20} ${yo.y - 28} C ${yo.x + 20} 118, ${puertaX} 130, ${puertaX} ${puertaY + 4}`}
        fill="none" stroke={C.turquesa} strokeWidth={2.5} strokeDasharray="2 6" strokeLinecap="round" />)}
      {yo && llamado && (<path d={`M${yo.x + 20} ${yo.y + 16} C 60 150, 120 120, ${puertaX - 15} 120`}
        fill="none" stroke={C.turquesa} strokeWidth={2.5} strokeDasharray="2 6" strokeLinecap="round" />)}

      {/* Consultorio */}
      <rect x={70} y={14} width={210} height={84} rx={12} fill="url(#sp-cons)" />
      <text x={86} y={34} fontSize={11} fontWeight={800} fill={C.azul}>CONSULTORIO</text>
      {nombreMedico && <text x={86} y={48} fontSize={10} fill="#475569">{nombreMedico}</text>}
      <rect x={218} y={46} width={50} height={22} rx={4} fill="#B6D8D2" />
      <circle cx={243} cy={34} r={7} fill={C.azul} /><path d="M231 47 q12 -12 24 0" fill={C.azul} />
      <circle cx={92} cy={80} r={5} fill={est.color} />
      <text x={102} y={84} fontSize={10} fontWeight={700} fill={C.azul}>{est.texto}</text>
      <rect x={puertaX - 23} y={96} width={46} height={5} fill={llamado ? C.turquesa : "#94A3B8"} />
      {llamado && <path d={`M${puertaX - 23} 100 a46 46 0 0 0 46 0`} fill="none" stroke={C.turquesa} strokeDasharray="3 3" />}

      {/* Sillas */}
      {Array.from({ length: totalSillas }, (_, i) => i + 1).map((n) => {
        const { x, y } = pos(n);
        const tipo = n === miSilla && !llamado ? "yo" : ocupadas.includes(n) ? "ocupada" : "libre";
        return <Silla key={n} x={x} y={y} n={n} tipo={tipo} />;
      })}

      {/* Paciente llamado caminando a la puerta */}
      {llamado && yo && (<g>
        <circle cx={puertaX} cy={116} r={30} fill="url(#sp-glow)" />
        <circle cx={puertaX} cy={110} r={7} fill="#fff" /><path d={`M${puertaX - 11} 128 q11 -14 22 0 v4 h-22z`} fill="#fff" />
        <rect x={puertaX + 21} y={104} width={52} height={18} rx={9} fill={C.naranja} />
        <text x={puertaX + 47} y={117} textAnchor="middle" fontSize={10} fontWeight={900} fill={C.marco}>¡PASA!</text>
      </g>)}

      <text x={137} y={FILA0 + filas * PASO_FILA / 2} fontSize={9} fill="rgba(255,255,255,.35)" letterSpacing={3}
        transform={`rotate(-90 137 ${FILA0 + filas * PASO_FILA / 2})`}>PASILLO</text>
      <Mata x={26} y={30} /><Mata x={324} y={30} /><Mata x={26} y={alto - 30} /><Mata x={324} y={alto - 66} />
      <rect x={250} y={alto - 60} width={80} height={22} rx={6} fill={C.recepcion} />
      <text x={290} y={alto - 45} textAnchor="middle" fontSize={9} fontWeight={700} fill="#CBD5E1">RECEPCIÓN</text>
      <rect x={130} y={alto - 18} width={90} height={16} fill={C.marco} />
      <text x={175} y={alto - 6} textAnchor="middle" fontSize={10} fontWeight={800} fill={C.turquesa} letterSpacing={2}>↑ ENTRADA</text>
    </svg>
  );
}
