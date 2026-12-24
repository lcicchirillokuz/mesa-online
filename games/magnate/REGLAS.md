# Magnate (reglas implementadas)

Juego de comprar propiedades al estilo del clásico ("Monopoly" es marca registrada, por eso acá se llama **Magnate**). Tablero de 40 casillas con barrios de Buenos Aires. De 2 a 6 jugadores.

- **Inicio**: cada jugador arranca con $1.500 en la Salida. Pasar por la Salida paga $200.
- **Turno**: tirás 2 dados y avanzás. Con **dobles** volvés a tirar; tres dobles seguidos te mandan a la cárcel.
- **Propiedades libres**: comprás al precio de la casilla o la dejás pasar (no hay subasta).
- **Alquileres**: el de la tarjeta; el doble si el dueño tiene todo el grupo sin casas; con casas u hotel, según la tabla. Estaciones: $25 / $50 / $100 / $200 según cuántas tenga el dueño. Servicios: 4 veces los dados (10 con los dos). Las hipotecadas no cobran.
- **Construir**: con todo el grupo de color y ninguna hipotecada, de a una casa y parejo (hasta 4 casas y después hotel). Vender una casa devuelve la mitad.
- **Hipotecas**: das la mitad del precio; para levantarla pagás eso + 10%. No se hipoteca si el grupo tiene casas.
- **Cárcel**: salís pagando $50, con la tarjeta "Salís libre", o sacando dobles (hasta 3 intentos; al tercero fallido pagás $50 y salís).
- **Suerte y Caja Comunitaria**: 13 tarjetas cada mazo, mezcladas por el servidor.
- **Intercambios**: en tu turno le proponés a otro jugador propiedades y/o plata a cambio de las suyas; el otro acepta o rechaza. No se pasan propiedades de un grupo con casas.
- **Deudas y quiebra**: si te quedás en negativo tenés que vender casas, hipotecar o intercambiar hasta cubrirlo; si no podés, te declarás en quiebra y tus propiedades pasan a quien le debías (o vuelven al banco).
- **Fin**: gana el último en pie o, al terminar la ronda 30, el de mayor patrimonio (plata + propiedades + casas).

Simplificaciones: sin subastas, sin límite de casas en el banco, el "Descanso" no junta plata, y en una quiebra con otro jugador el acreedor recibe las propiedades (la plata ya la había cobrado).
