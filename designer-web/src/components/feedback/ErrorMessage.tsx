export default function ErrorMessage({ message = 'Có lỗi xảy ra' }) {
  return <p role="alert">{message}</p>
}
