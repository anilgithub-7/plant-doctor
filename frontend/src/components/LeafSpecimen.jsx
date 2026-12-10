/** A hand-drawn leaf with lesions, used as the product illustration. */
export default function LeafSpecimen({ className = "" }) {
  return (
    <svg className={`specimen ${className}`} viewBox="0 0 320 320" role="img" aria-label="Illustration of a leaf with blight spots">
      <defs>
        <linearGradient id="leafFill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5f9a5a" />
          <stop offset="1" stopColor="#2f6b3c" />
        </linearGradient>
        <radialGradient id="lesion" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#3b2a17" />
          <stop offset=".55" stopColor="#6b4a23" />
          <stop offset=".8" stopColor="#8a6a2c" />
          <stop offset="1" stopColor="#c9b24a" stopOpacity=".55" />
        </radialGradient>
      </defs>
      {/* stem */}
      <path d="M160 300 C158 280 157 262 160 246" stroke="#2c5a34" strokeWidth="5" fill="none" strokeLinecap="round" />
      {/* blade */}
      <path d="M160 248 C96 236 52 180 58 116 C62 70 104 30 160 18 C216 30 258 70 262 116 C268 180 224 236 160 248Z" fill="url(#leafFill)" />
      {/* midrib + veins */}
      <g stroke="#cfe3c4" strokeOpacity=".55" fill="none" strokeLinecap="round">
        <path d="M160 246 C160 180 160 100 160 26" strokeWidth="2.4" />
        {[60, 92, 124, 156, 188, 216].map((y, i) => (
          <g key={y} strokeWidth="1.3">
            <path d={`M160 ${y + 22} C${140 - i * 2} ${y + 10} ${118 - i * 3} ${y} ${94 + i * 2} ${y - 14}`} />
            <path d={`M160 ${y + 22} C${180 + i * 2} ${y + 10} ${202 + i * 3} ${y} ${226 - i * 2} ${y - 14}`} />
          </g>
        ))}
      </g>
      {/* lesions with concentric rings */}
      {[
        [118, 150, 17], [196, 118, 12], [138, 196, 10], [205, 178, 15], [112, 98, 7],
      ].map(([x, y, r]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r={r * 1.5} fill="#d9c25a" opacity=".35" />
          <circle cx={x} cy={y} r={r} fill="url(#lesion)" />
          <circle cx={x} cy={y} r={r * 0.62} fill="none" stroke="#2a1d0f" strokeOpacity=".45" strokeWidth="1" />
          <circle cx={x} cy={y} r={r * 0.3} fill="none" stroke="#2a1d0f" strokeOpacity=".45" strokeWidth="1" />
        </g>
      ))}
      {/* annotation */}
      <g className="specimen-annot">
        <circle cx="205" cy="178" r="24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="3 3" />
        <path d="M226 192 L262 222 L300 222" stroke="currentColor" strokeWidth="1.2" fill="none" />
      </g>
    </svg>
  );
}
