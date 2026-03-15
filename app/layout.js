export const metadata = {
  title: "Vallar Originals Sales Panel",
  description: "Painel de vendas da oficina Vallar Originals",
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
