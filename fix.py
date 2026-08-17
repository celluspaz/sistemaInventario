import io
with io.open('app.js', 'r', encoding='utf-8') as f:
    c = f.read()
c = c.replace('\\`', '`').replace('\\${', '${')
with io.open('app.js', 'w', encoding='utf-8') as f:
    f.write(c)
print("Done")
