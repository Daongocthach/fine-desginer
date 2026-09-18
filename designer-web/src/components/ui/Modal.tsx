export default function Modal({ title, children }) {
  return (
    <div className="form-card">
      <h2>{title}</h2>
      {children}
    </div>
  )
}
