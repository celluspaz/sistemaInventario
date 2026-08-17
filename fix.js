const fs = require('fs');
let c = fs.readFileSync('app.js', 'utf-8');
c = c.replace(/\\`/g, '`').replace(/\\\$\{/g, '${');
fs.writeFileSync('app.js', c);
console.log('Done');
