# Las pruebas de Drive repartidas en grupos a la vez: sh deprisa.sh [veces]
rm -rf test-results/g; mkdir -p test-results/g; i=0
for p in móvil ordenador; do for k in "aparece en el otro|sin conexión el" "se corta" "volver a la copia|llega algo" "dos ventanas|sin conectar|clave mala|tope de repaso"; do i=$((i+1))
  npx playwright test drive.spec.js --project=$p -g "$k" --repeat-each=${1:-1} --output=test-results/g/$i > test-results/g-$i.txt 2>&1 &
done; done; wait
cat test-results/g-*.txt | grep -E "^ +(x|[0-9]+ (passed|failed))|Error:|Expected|Received|^    >" | cut -c1-240; rm -f test-results/g-*.txt
