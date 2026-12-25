# Magnate (reglas implementadas)

Las reglas oficiales del juego clásico de comprar propiedades ("Monopoly" es marca registrada, por eso acá se llama **Magnate** y las calles son barrios de Buenos Aires). De 2 a 6 jugadores.

- **Inicio**: $1.500 cada uno, en la Salida. Pasar o caer en la Salida paga $200.
- **Turno**: tirás 2 dados y avanzás. Con **dobles** volvés a tirar; tres dobles seguidos te mandan a la cárcel.
- **Propiedad libre**: la comprás al precio de lista o **se subasta** entre todos (también quien no la quiso). Gana la oferta más alta; si nadie puja, queda del banco.
- **Alquileres**: el de la tarjeta; el **doble** si el dueño tiene todo el grupo y el lote no tiene casas; con casas u hotel según la tabla. Estaciones: $25 / $50 / $100 / $200 según cuántas tenga el dueño. Servicios: 4 veces los dados (10 veces con los dos). Las hipotecadas no cobran. El dueño cobra aunque esté en la cárcel.
- **Construir**: con todo el grupo de color y ninguna hipotecada, **parejo** (ningún lote puede tener 2 casas más que otro del grupo). 4 casas y después hotel (las 4 casas vuelven al banco). El banco tiene **32 casas y 12 hoteles**: si se acaban, no se construye.
- **Vender** casas y hoteles al banco a mitad de precio, también parejo. Al vender un hotel se cambia por 4 casas (si el banco no tiene, se venden también).
- **Hipotecas**: recibís la mitad del precio; para levantarla pagás eso + 10%. Solo sin casas en el grupo.
- **Construir, vender e hipotecar se puede en cualquier momento**, también en el turno de otro (menos durante una subasta).
- **Cárcel**: salís pagando $50 antes de tirar, con la tarjeta "Salís libre", o sacando dobles (sin volver a tirar). Hasta 3 intentos; al tercero fallido pagás $50 y avanzás lo que sacaste.
- **Suerte y Caja Comunitaria**: las 16 tarjetas de cada mazo del juego clásico, mezcladas por el servidor. "Estación más cercana" paga el doble; "servicio más cercano" se paga 10 veces una tirada nueva. La tarjeta "Salís libre" se guarda, se puede intercambiar y vuelve al fondo del mazo al usarla.
- **Intercambios**: en tu turno le proponés a otro propiedades, plata y tarjetas "Salís libre" a cambio de las suyas; el otro acepta o rechaza. No se pasan propiedades de un grupo con casas. Quien recibe una hipotecada paga el 10% de interés al banco.
- **Deudas**: si debés más de lo que tenés, vendés, hipotecás o intercambiás hasta cubrirlo. Si no podés, **quiebra**: con un jugador, este se queda con todo (tu plata, la venta de tus casas a mitad de precio, tus propiedades pagando 10% por las hipotecadas y tus tarjetas). Con el banco, tus propiedades se subastan.
- **Fin**: gana el último que queda en pie. (Hay una opción interna de límite de rondas, apagada por defecto.)

Diferencias chicas por ser online: los intercambios los propone el jugador en turno; la subasta es por ofertas libres (cada uno puja cuando quiere y se retira cuando quiere); quien hereda una hipotecada paga el 10% y puede levantarla después pagando el 110%.

## Pantalla

- Tablero **3D low-poly** con three.js (se descarga solo al abrir una partida de Magnate): fichas, casas, hoteles, dados que ruedan y mazos en el centro con la tarjeta que sale volando. Arrastrá para girar, rueda o pellizco para acercar, tocá una casilla para ver su ficha.
- Optimizado para compus modestas: sin sombras, resolución limitada a 1,5×, y solo dibuja cuando algo cambia o se mueve.
- Botón **2D** para compus sin WebGL o si preferís la vista plana (se recuerda la elección).
