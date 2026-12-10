import fs from 'fs';
let content = fs.readFileSync('src/components/UserDashboard.tsx', 'utf-8');

// Config text
content = content.replace(/تنبيه تهيئة البيانات • Configuration Alert/g, "{t(language, 'configAlert')}");
content = content.replace(/<strong>خطأ في الوصول \(Unauthorized\):<\/strong> ملف Google Sheet الخاص بك غير متاح للعامة أو لم يتم تفعيل خيار المشاركة بالرابط\./g, "{t(language, 'unauthorizedError')}");
content = content.replace(/<p className="text-neutral-700 dark:text-neutral-300 text-sm leading-relaxed">\s*لحل هذه المشكلة وظهور الأنمي في الموقع للمستخدمين، يرجى اتباع الخطوات التالية بدقة:\s*<\/p>/g, '<p className="text-neutral-700 dark:text-neutral-300 text-sm leading-relaxed">\n{t(language, \'unauthorizedFix\')}\n</p>');
content = content.replace(/الموقع قيد التهيئة حالياً أو لم يتم العثور على بيانات\. يرجى تسجيل الدخول كـ <strong>Admin<\/strong> لبرمجة وربط ملف الـ Google Sheets وبناء قاعدة بيانات الأنميات\./g, "{t(language, 'notConfigured')}");
content = content.replace(/Error Details:/g, "{t(language, 'errorDetails')}");

// Top nav
content = content.replace(/Back to Home/g, "{t(language, 'backToHome')}");
content = content.replace(/<span className="text-neutral-500">Episodes<\/span>/g, '<span className="text-neutral-500">{t(language, \'episodes\')}</span>');
content = content.replace(/<span className="text-neutral-500">Status<\/span>/g, '<span className="text-neutral-500">{t(language, \'status\')}</span>');

// Episodes logic
content = content.replace(/No episodes available/g, "{t(language, 'noEpisodes')}");
content = content.replace(/Season \{season\}/g, "{t(language, 'season')} {season}");
content = content.replace(/>Watch</g, ">{t(language, 'watch')}<");
content = content.replace(/'Watch'/g, "t(language, 'watch')");
content = content.replace(/>Download</g, ">{t(language, 'download')}<");
content = content.replace(/'DL'/g, "t(language, 'download')");

// Library page
content = content.replace(/Library/g, "{t(language, 'library')}");
content = content.replace(/Browse Collection/g, "{t(language, 'browseCollection')}");
content = content.replace(/placeholder="Search titles, genres..."/g, "placeholder={t(language, 'search')}");
content = content.replace(/No results found/g, "{t(language, 'noResults')}");
content = content.replace(/Coming Soon/g, "{t(language, 'comingSoon')}");
content = content.replace(/'Unknown'/g, "t(language, 'unknown')");
content = content.replace(/>\s*View\s*</g, "> {t(language, 'view')} <");
content = content.replace(/• \{show.episodes.length} EP/g, "• {show.episodes.length} {t(language, 'ep')}");
content = content.replace(/EP \{ep\.episodeNumber\.toString\(\)\.padStart\(2, '0'\)\}/g, "{t(language, 'ep')} {ep.episodeNumber.toString().padStart(2, '0')}");

fs.writeFileSync('src/components/UserDashboard.tsx', content, 'utf-8');
console.log('User Dashboard updated');
