// Soft botanical backdrop: drawn leaves, no photographs. Fixed behind the app, ignores pointer events.
const LEAF = 'M0 0C28-46 100-58 150 0 100 58 28 46 0 0Z';
type P = { x: number; y: number; r: number; s: number; fill: string; op?: number; blur?: number };
const style = (blur?: number) => (blur ? { filter: `blur(${blur}px)` } : undefined);

function Leaf({ x, y, r, s, fill, op = 1, blur }: P) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} opacity={op} style={style(blur)}>
      <path d={LEAF} fill={fill} />
      <path d="M0 0H146" stroke="#fff" strokeOpacity=".3" strokeWidth="2" />
      {[28, 56, 84, 112].map(v => (
        <g key={v} stroke="#fff" strokeOpacity=".16" strokeWidth="1.4"><path d={`M${v} 0 ${v + 20}-26`} /><path d={`M${v} 0 ${v + 20} 26`} /></g>
      ))}
    </g>
  );
}
function Frond({ x, y, r, s, fill, op = 1, blur }: P) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} opacity={op} style={style(blur)}>
      <path d="M0 0H190" stroke={fill} strokeWidth="3" />
      {Array.from({ length: 12 }, (_, i) => {
        const px = 14 + i * 14, len = 38 - i * 2;
        return (
          <g key={i} fill={fill}>
            <ellipse cx={px + 8} cy={-len / 2} rx="6" ry={len / 2} transform={`rotate(24 ${px} 0)`} />
            <ellipse cx={px + 8} cy={len / 2} rx="6" ry={len / 2} transform={`rotate(-24 ${px} 0)`} />
          </g>
        );
      })}
    </g>
  );
}

export function BotanicalBackground() {
  return (
    <div className="botanical-bg" aria-hidden="true">
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <Frond x={-10} y={640} r={-68} s={2.3} fill="#6FA08F" op={0.7} blur={1} />
        <Leaf x={40} y={890} r={-52} s={2.3} fill="#1F4F44" op={0.92} blur={2} />
        <Leaf x={20} y={910} r={-22} s={2} fill="#2F6B5C" op={0.85} />
        <Leaf x={130} y={910} r={-78} s={1.6} fill="#8FB8AE" op={0.6} blur={1} />
        <Leaf x={1400} y={10} r={150} s={2.5} fill="#2A5E50" op={0.92} blur={3} />
        <Leaf x={1445} y={150} r={172} s={2.1} fill="#3E7A6E" op={0.8} />
        <Leaf x={1300} y={-10} r={122} s={1.8} fill="#A8C8BB" op={0.6} blur={2} />
        <Frond x={1445} y={340} r={196} s={2.4} fill="#8FB8AE" op={0.55} blur={1.5} />
        <Frond x={0} y={70} r={26} s={1.7} fill="#A8C8BB" op={0.4} blur={2} />
        <Leaf x={1180} y={930} r={-104} s={1.7} fill="#3E7A6E" op={0.4} blur={7} />
      </svg>
    </div>
  );
}
