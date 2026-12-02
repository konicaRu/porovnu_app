import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {title:'Поровну — общий счёт поездки',description:'Добавляйте общие расходы, делитесь ссылкой и узнайте, кто кому сколько должен. Все расходы делятся поровну.',robots:{index:false,follow:false},referrer:'no-referrer',icons:{icon:'/favicon.svg'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="ru"><body>{children}</body></html>;}
