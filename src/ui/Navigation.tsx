import type { View } from '../graphics/view'
import { Icon } from './Icons'

export function Navigation({ view, hidden }: { view: View, hidden: boolean }) {
  return <div className="navigation" hidden={hidden}>
    <div className="tips">
      <span><Icon name="rotate" size={16}/>Drag to rotate</span>
      <span className="pan"><Icon name="move" size={16}/>Right-drag to pan</span>
      <span><Icon name="scroll" size={16}/><b>Scroll</b><b>Pinch</b> to zoom</span>
    </div>
    <div role="group" aria-label="View controls" className="tools">
      <button className="tool" aria-label="Zoom out" title="Zoom out (−)" onClick={() => view.scale(1 / 1.25)}>
        <Icon name="minus" />
      </button>
      <button className="tool" aria-label="Reset view" title="Reset view (0)" onClick={() => view.reset()}>
        <Icon name="reset" />
      </button>
      <button className="tool" aria-label="Zoom in" title="Zoom in (+)" onClick={() => view.scale(1.25)}>
        <Icon name="plus" />
      </button>
    </div>
  </div>
}
