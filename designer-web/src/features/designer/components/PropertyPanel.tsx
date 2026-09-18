import ActionPanel from './ActionPanel'
import DataBindingPanel from './DataBindingPanel'

export default function PropertyPanel() {
  return (
    <aside className="property-panel">
      <h2>Thuộc tính</h2>
      <div className="form-stack compact-form">
        <label>
          Tên widget
          <input className="field field-dark" value="Header Title" readOnly />
        </label>
        <label>
          Nội dung
          <input className="field field-dark" value="Production Overview" readOnly />
        </label>
        <div className="two-columns">
          <label>
            X<input className="field field-dark" value="80" readOnly />
          </label>
          <label>
            Y<input className="field field-dark" value="54" readOnly />
          </label>
        </div>
        <div className="two-columns">
          <label>
            Rộng
            <input className="field field-dark" value="280" readOnly />
          </label>
          <label>
            Cao
            <input className="field field-dark" value="64" readOnly />
          </label>
        </div>
        <DataBindingPanel />
        <ActionPanel />
      </div>
    </aside>
  )
}
