import "./admin.css";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <main className="admin-panel">{children}</main>;
}
