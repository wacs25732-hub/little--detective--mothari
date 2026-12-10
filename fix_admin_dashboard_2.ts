import fs from 'fs';

let content = fs.readFileSync('src/components/AdminDashboard.tsx', 'utf-8');

// Strip any dark: prefixes from classes
content = content.replace(/dark:bg-[a-zA-Z0-9/]+/g, '');
content = content.replace(/dark:text-[a-zA-Z0-9/]+/g, '');
content = content.replace(/dark:border-[a-zA-Z0-9/]+/g, '');
content = content.replace(/dark:hover:[a-zA-Z0-9/-]+/g, '');

content = content.replace(/\s+/g, ' ');

fs.writeFileSync('src/components/AdminDashboard.tsx', content);
console.log("Cleaned up AdminDashboard.tsx");
