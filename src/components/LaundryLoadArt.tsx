export default function LaundryLoadArt({ size }: { size: number }) {
  return (
    <svg className="booking-load-art" viewBox="0 0 100 76" fill="none" aria-hidden="true" focusable="false">
      <g transform={`translate(${(100 - (56 + size * 10)) / 2} ${12 - size * 2}) scale(${.7 + size * .14})`} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 29V20c0-5 8-5 8 0v9M48 29V19c0-5 8-5 8 0v10" />
        <path d="M12 29c-3-10 5-17 15-13 2-9 15-10 19-2 10-4 20 2 18 15" fill="#d8effa" />
        <path d="m27 16 7 5m12-7-4 8" />
        <path d="M7 29h63l-6 36H13L7 29Z" fill="#edf8ff" />
        <path d="M5 29h67M23 39l2 17m14-17v17m16-17-2 17" />
      </g>
    </svg>
  );
}
