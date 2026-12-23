set -e
npx --yes esbuild app.js --bundle --minify --format=iife --loader:.jpg=dataurl --outfile=app.b.js --log-level=error
python3 - <<'P'
h=open('page.src.html').read();c=open('page.css').read();j=open('app.b.js').read().replace('</script','<\\/script')
open('index.html','w').write(h.replace('/*CSS*/',c).replace('/*JS*/',j));print(len(h)+len(c)+len(j))
P
