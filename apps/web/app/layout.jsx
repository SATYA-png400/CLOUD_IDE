import './globals.css'

export const metadata = {
  title: 'Cloud IDE',
  description: 'Distributed Cloud IDE',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
