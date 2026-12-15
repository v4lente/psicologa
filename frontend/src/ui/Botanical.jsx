// Decorative sprigs and contour lines shared by the workspace and sign-in.
function Sprig({ transform, color }) {
  return (
    <g transform={transform} stroke={color} fill={color} strokeWidth="1.1" strokeLinejoin="round">
      <path d="M0 0Q30 -93 103 -161" fill="none" />
      {[0.2, 0.34, 0.48, 0.62, 0.76].map((t) => (
        <g
          key={t}
          transform={`translate(${60*t + 43*t*t} ${-186*t + 25*t*t}) rotate(${17 + 34*t}) scale(${1.1 - 0.6*t})`}
        >
          <path d="M0 0C-29 -18 -19 -42 -38 -58Q-5 -46 0 0Z" fillOpacity=".24" />
          <path d="M0 0Q-10 -23 -29 -46" fill="none" />
          <path d="M0 -10Q8 -42 45 -50C33 -29 31 -16 2 -10Z" fillOpacity=".42" />
          <path d="M0 -10Q18 -29 36 -42" fill="none" />
        </g>
      ))}
      <path d="M89 -145Q87 -176 130 -197Q123 -164 89 -145Z" fillOpacity=".35" />
    </g>
  );
}

export function Botanical() {
  return (
    <svg
      className="botanical"
      viewBox="0 0 570 180"
      preserveAspectRatio="xMaxYMax meet"
      aria-hidden="true"
      fill="none"
    >
      <circle cx="340" cy="141" r="113" fill="#edb8b2" opacity=".5" />
      <circle cx="344" cy="149" r="135" stroke="#c18a69" opacity=".55" />
      <path d="M0 195Q140 43 325 141T610 32V200Z" fill="#ebc3d4" opacity=".57" />
      <path d="M90 185Q231 52 401 133T600 15" stroke="#b78573" opacity=".55" />
      <path d="M173 193Q290 97 408 118T575 33V188Z" fill="#cf98b5" opacity=".33" />
      <Sprig transform="translate(378 218) rotate(-13) scale(.95)" color="#6e395d" />
      <Sprig transform="translate(357 224) scale(-.96 .96) rotate(12)" color="#77516b" />
      <Sprig transform="translate(296 231) scale(-.81 .81) rotate(32)" color="#995573" />
      <Sprig transform="translate(429 219) rotate(21) scale(.78)" color="#77516b" />
      <g fill="#b77755">
        <path d="M175 45q0 10 9 11-9 0-9 11 0-11-9-11 9-1 9-11M483 29q0 9 7 10-7 0-7 10 0-10-7-10 7-1 7-10" />
        <circle cx="196" cy="41" r="2.3" />
        <circle cx="502" cy="56" r="2" />
      </g>
    </svg>
  );
}
