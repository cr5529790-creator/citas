# Agenda de Citas en Solana

Proyecto final del **Solana Engineering Track: Advanced** (WayLearn / Solana Foundation).

## Autora
- Nombre para el certificado: Camila Rodríguez López
- Correo de registro: [TU CORREO DE REGISTRO]

## Ruta elegida
Proyecto propio: agenda de citas para un negocio de servicios (estética, consultorio, barbería).
Usa cuentas relacionadas con PDAs, un cliente basado en su IDL y un frontend con wallet.

## Propósito
Un negocio registra sus servicios (precio y duración) y agenda citas para sus clientes. Las citas se
pueden completar, reagendar o cancelar respetando reglas de horario. Todo queda en Solana (Devnet) y
solo la wallet dueña del negocio puede modificar sus datos.

## Despliegue
- Red: Devnet
- Program ID: `6bBqqm91p6gSWB5bdRUTHwG4UFJ6f6AcWu5k1gVKjHDS`
- Explorer: https://explorer.solana.com/address/6bBqqm91p6gSWB5bdRUTHwG4UFJ6f6AcWu5k1gVKjHDS?cluster=devnet

## Cuentas (PDAs)
| Cuenta | Seeds | Datos |
|---|---|---|
| Negocio | `["negocio", owner]` | dueño, nombre, contadores |
| Servicio | `["servicio", negocio, id]` | nombre, precio (centavos), duración, activo |
| Cita | `["cita", negocio, id]` | servicio, cliente, fecha/hora, estado |

Equivalencias con el proyecto guiado: **Negocio ↔ Registro**, **Cita ↔ Cliente/Venta** (cada cita
es una operación del negocio con un cliente), **Servicio** es el catálogo.

## Instrucciones del programa
| Instrucción | Qué hace | Validaciones |
|---|---|---|
| `crear_negocio` | Crea el negocio de la wallet | nombre 1–32 caracteres |
| `agregar_servicio` | Alta de servicio | precio > 0, duración 10–480 min, solo la dueña |
| `cambiar_estado_servicio` | Activa o desactiva un servicio | solo la dueña |
| `agendar_cita` | Crea una cita | servicio activo, fecha en el futuro |
| `completar_cita` | Marca la cita como completada | solo si está agendada |
| `reagendar_cita` | **Reto:** cambia la fecha | 1 h de anticipación, fecha futura y distinta |
| `cancelar_cita` | **Reto:** cancela la cita | al menos 1 h de anticipación |
| `eliminar_cita` | Cierra la cuenta y devuelve la renta | **solo si ya no está agendada** |

Seguridad: la dueña firma (`Signer`), `has_one = owner` en el negocio, `has_one = negocio` en
servicios y citas, `close = owner` al eliminar y errores propios con mensaje claro.

## Aporte propio (reto)
Reagendar y cancelar citas con **validación de horario en Rust**: no se puede cancelar ni reagendar
con menos de 1 hora de anticipación, ni mover una cita al pasado o al mismo horario. El frontend
tiene un selector de fecha y los botones **Reagendar** y **Cancelar** en cada cita, y muestra el
mensaje de error cuando la regla no se cumple.

Cómo comprobarlo:
1. `anchor test` → pruebas que empiezan con `RETO:`.
2. En el frontend agenda una cita para dentro de 20 minutos e intenta cancelarla → aparece
   "Se necesita al menos 1 hora de anticipacion para cancelar o reagendar".

## Requisitos
Solana CLI 2.1.x, Anchor 0.31.x, Node 20 o superior, Phantom en Devnet.

## Ejecución
```bash
# pruebas (localnet)
anchor keys sync
anchor build
anchor test

# frontend
cd app
npm install
npm run dev        # http://localhost:5173
```

## Pruebas y evidencias
- `anchor test`: 13 pruebas pasando (`docs/evidencias/anchor-test.txt`).
- Transacción verificable en Devnet: Despliegue del programa: https://explorer.solana.com/tx/2mXiDZKzRYD26UU7dD9UKAGPV1oeB3mGsc5tqkD1AgKvRvH1rS8WQUgK6meGFJ8KJZDqSktHUvSfAX7Wwr4u1hE?cluster=devnet
- Capturas: `docs/evidencias/`

## Uso de IA
Usé IA como apoyo. Revisé, entendí y probé el código.
