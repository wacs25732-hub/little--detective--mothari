import fs from 'fs';

let content = fs.readFileSync('src/components/AdminDashboard.tsx', 'utf-8');

// Replace standard variables
content = content.replace(/bg-white dark:bg-black/g, 'bg-black/40 backdrop-blur-md rounded-2xl border border-white/10 shadow-lg');
content = content.replace(/text-black dark:text-white/g, 'text-white drop-shadow-md');
content = content.replace(/border-black\/20 dark:border-white\/20/g, 'border-white/10');
content = content.replace(/border-black\/10 dark:border-white\/10/g, 'border-white/5');
content = content.replace(/text-neutral-700 dark:text-neutral-300/g, 'text-neutral-300 drop-shadow-sm');
content = content.replace(/text-neutral-600 dark:text-neutral-400/g, 'text-neutral-400 font-mono tracking-widest');
content = content.replace(/hover:border-black dark:hover:border-white/g, 'hover:border-yellow-500/50');
content = content.replace(/border-black dark:border-white/g, 'border-white/20');
content = content.replace(/bg-neutral-100 dark:bg-neutral-900/g, 'bg-black/60 shadow-inner rounded-xl');
content = content.replace(/hover:bg-neutral-100 dark:hover:bg-neutral-900/g, 'hover:bg-black/80');
content = content.replace(/bg-black text-white/g, 'bg-yellow-500 text-black shadow-[0_0_15px_rgba(234,179,8,0.2)] font-bold');
content = content.replace(/bg-white text-black/g, 'bg-yellow-500 text-black border border-yellow-500 shadow-[0_0_15px_rgba(234,179,8,0.2)] hover:bg-yellow-400 transition-all font-bold');

// Tweak some specific UI strings that might mismatch
content = content.replace(/bg-black\/95/g, 'bg-black/95 backdrop-blur-xl');
content = content.replace(/shadow-2xl/g, 'shadow-[0_0_50px_rgba(234,179,8,0.1)] rounded-2xl');
content = content.replace(/bg-neutral-800 text-black dark:text-white/g, 'bg-black/80 text-yellow-500 border border-yellow-500/20');


fs.writeFileSync('src/components/AdminDashboard.tsx', content);
console.log("AdminDashboard updated.");
