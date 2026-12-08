# Configuración de ePayco para TORIEL

## Variables de entorno

Configúralas en el entorno privado del servidor; no guardes llaves en el repositorio ni en JavaScript:

```dotenv
EPAYCO_TEST_MODE=true
EPAYCO_PUBLIC_KEY=
EPAYCO_PRIVATE_KEY=
EPAYCO_CUSTOMER_ID=
EPAYCO_P_KEY=
EPAYCO_ACCOUNT_NAME=TORIEL
EPAYCO_SPLIT_ENABLED=false
EPAYCO_COMMISSION_PERCENT=15
```

El servidor lee el archivo `.env` según `php/env_loader.php`. En el checkout de pruebas se requieren las llaves API de prueba. `EPAYCO_CUSTOMER_ID` y `EPAYCO_P_KEY` validan la firma de la notificación de ePayco.

La URL de confirmación que debe poder alcanzar ePayco es:

```text
https://<dominio-de-TORIEL>/php/compra/epayco_confirmacion.php
```

`APP_BASE_URL` debe apuntar al mismo dominio HTTPS, para que el retorno del checkout y la confirmación lleguen al entorno correcto.

El checkout activo es Smart Checkout de ePayco. Los archivos antiguos de Wompi y el simulador TORIEL no forman parte de este flujo.

## Pruebas

1. Deja `EPAYCO_TEST_MODE=true` y `EPAYCO_SPLIT_ENABLED=false`.
2. Usa las credenciales de prueba suministradas por ePayco y crea un pedido desde la tienda.
3. Completa el checkout con los medios/datos de prueba vigentes publicados por ePayco.
4. Comprueba en `TAB_PAGOS` los estados pendiente, aprobado o rechazado, y en el historial del cliente y perfil PYME el pedido resultante.
5. Repite la notificación de confirmación y valida que no duplique la factura ni descuente dos veces el inventario.

Estas pruebas validan el checkout y la confirmación, **no** el reparto de fondos ni la comisión al vendedor. El envío se coordina directamente con la PYME y no se suma al pago en línea. El total que se envía a ePayco sale del pedido y de sus precios e IVA congelados en servidor.

## Habilitación de Split Payments

No habilites cobros reales hasta que ePayco confirme para la cuenta TORIEL:

- activación del modelo agregador y Split Payments;
- registro/aceptación de cada PYME receptora y sus identificadores de comercio;
- sintaxis vigente de `splitPayment` y confirmación de cómo se calcula el 15% de comisión TORIEL;
- pruebas de dispersión y conciliación para pagos aprobados, rechazados y reversados.

Después de recibir la aprobación, configura `EPAYCO_RECEIVER_<NIT>` para cada NIT PYME usando el identificador de receptor entregado por ePayco. No incluyas guiones ni signos en el sufijo del NIT; por ejemplo, `EPAYCO_RECEIVER_900123456`. Activa `EPAYCO_SPLIT_ENABLED=true` solo cuando esos receptores estén configurados. Si falta uno, TORIEL debe rechazar el inicio del pago para esa PYME.

Solo después de completar las pruebas de reparto, establece `EPAYCO_TEST_MODE=false`. El backend bloquea el cobro real si Split Payments no está habilitado.

## Base de datos

La confirmación de pago usa la estructura actual de `TAB_PAGOS`, pedidos, facturas, inventario reservado y sus funciones. Aplica en la base de pruebas las versiones vigentes de las funciones SQL antes de validar el flujo. En particular, vuelve a ejecutar `funciones sql/FN_ACTUALIZAR_ESTADO_PEDIDO.sql` para que su consulta use `ID_USUARIO`, que es el nombre de la columna del esquema actual.

