export default function DesignerLayout({ header, children }) {
  return (
    <main className="designer-page">
      {header}
      <div className="designer-workspace">{children}</div>
    </main>
  )
}
