/** De publieke app van een club: Klassement-stijl; de club is herkenbaar aan logo en naam in de kop. */
export default function PubliekLayout({ children }: LayoutProps<"/[org]">) {
  return <div className="flex min-h-full flex-1 flex-col">{children}</div>;
}
