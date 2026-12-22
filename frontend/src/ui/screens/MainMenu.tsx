export default function MainMenu({ onStart, onTutorial, highScore }: { onStart: () => void; onTutorial: () => void; highScore: number }) {
  return (
    <div className="scene relative flex flex-col items-center justify-center w-full h-full text-white select-none">
      <div className="absolute bottom-0 inset-x-0 flex items-end gap-1 opacity-70">
        {[90,150,110,200,130,80,170,120,210,100,160,95].map((h, i) => (
          <div key={i} className="flex-1 rounded-t-md" style={{ height: h, background: 'repeating-linear-gradient(#0000 0 12px,#ffd16655 12px 17px), #111936' }} />
        ))}
      </div>
      <div className="absolute bottom-0 inset-x-0 h-12 bg-[#070a18]">
        {['#38e8ff','#ff8a3d','#ffd166'].map((c, i) => (
          <i key={c} className="car" style={{ color: c, top: 8 + i * 13, animationDuration: `${4 + i * 1.7}s` }} />
        ))}
      </div>
      <div className="relative flex flex-col items-center pop">
        <h1 className="title text-center"><span className="text-[#38e8ff]">TRANSIT</span><br /><span className="text-[#ff8a3d]">RUSH</span></h1>
        <p className="mt-4 mb-1 text-[#ffd166] tracking-[.2em] uppercase text-sm font-semibold">Beat the clock. Find your way.</p>
        {highScore > 0 && (
          <p className="mb-4 text-slate-400 text-xs tracking-widest">🏆 BEST&nbsp;&nbsp;<span className="text-yellow-400 font-bold">{highScore}</span></p>
        )}
        {highScore === 0 && <div className="mb-5" />}
        <button onClick={onStart} className="btn btn-go text-xl">START JOURNEY</button>
        <button onClick={onTutorial} className="btn btn-alt mt-3" style={{ fontSize: 13, padding: '10px 28px' }}>📖 HOW TO PLAY</button>
        <div className="panel mt-6 mb-10 px-7 py-4 w-[460px] text-sm text-slate-300 space-y-2">
          <p className="font-bold tracking-widest text-[#38e8ff]">QUICK CONTROLS</p>
          <p><span className="key">W</span><span className="key">A</span><span className="key">S</span><span className="key">D</span> or <span className="key">↑</span><span className="key">←</span><span className="key">↓</span><span className="key">→</span> to move</p>
          <p><span className="key">E</span> at a station or bus stop to board / get off</p>
          <p>Reach the flag in time. Watch your money and stress.</p>
        </div>
      </div>
    </div>
  );
}
