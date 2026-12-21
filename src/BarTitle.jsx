export default function BarTitle({ title }) {
  if (!title) return null;
  return (
    <span className="bar-title" aria-hidden="true">
      {title.icon && <img src={title.icon} alt="" />}
      <b>{title.game}</b>
      <span className="muted">{title.page}</span>
    </span>
  );
}
