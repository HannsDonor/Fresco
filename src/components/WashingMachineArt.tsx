import { Check, Shirt, Radar } from "lucide-react";

export default function WashingMachineArt() {
  return (
    <div className="laundry-art" aria-hidden="true">
      <span className="laundry-bubble bubble-one" /><span className="laundry-bubble bubble-two" /><span className="laundry-bubble bubble-three" />
      <div className="laundry-art-floor" />
      <div className="laundry-towels"><span /><span /><span /></div>
      <div className="laundry-bottle"><span /></div>
      <div className="laundry-machine">
        <div className="machine-top"><div className="machine-drawer"><span /></div><div className="machine-display">0:24</div><div className="machine-dial" /></div>
        <div className="machine-brand">FresCo</div>
        <div className="machine-door">
          <div className="machine-glass"><div className="machine-drum"><span /><span /><span /></div><div className="machine-water" /><div className="machine-glint" /></div>
          <div className="machine-handle" />
        </div>
        <div className="machine-bottom"><span /><span /></div>
      </div>
      <div className="laundry-basket"><Shirt size={42} strokeWidth={1.4} /><div /><span /></div>
      <div className="laundry-status status-ready"><span className="laundry-status-icon"><Check size={19} strokeWidth={2.5} /></span><div><strong>Order Ready!</strong><span>Fresh, folded &amp; all yours.</span></div></div>
      <div className="laundry-status status-tracking"><span className="laundry-status-icon"><Radar size={21} strokeWidth={1.8} /></span><div><strong>Real-time Tracking</strong><span>A little peace of mind.</span></div></div>
    </div>
  );
}
