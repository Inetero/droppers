# droppers.ar — catálogo

Catálogo que copia solo los productos de newyorkstore.com.py: fotos, talles y stock por talle, con precio en pesos + 35%. Pedidos por WhatsApp.

- `scripts/sync.mjs` recorre el catálogo, pasa el precio USD a pesos con el dólar del día (dolarapi.com) y suma el recargo. Guarda `data/products.json`.
- GitHub Actions lo corre cada 4 horas (Actions → Actualizar catálogo → Run workflow para hacerlo a mano).
- Si la página de Paraguay falla y trae menos de la mitad de productos, no se pisa el catálogo anterior.

## config.json

| Campo | Qué hace |
|---|---|
| `tienda` | Nombre arriba |
| `whatsapp` | 549 + característica sin 0 + número sin 15 |
| `recargo` | `0.35` = 35% |
| `dolar` | `blue`, `oficial`, `tarjeta`, `bolsa` (MEP) o `fijo` |
| `dolarFijo` | Valor si `dolar` es `fijo` |
| `redondeo` | Redondea el precio hacia arriba |
| `textoEnvio` | Texto del pie |

El stock es el de ellos al momento de actualizar: confirmá disponibilidad antes de cobrar.
