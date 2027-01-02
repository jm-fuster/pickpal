import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { BackLink } from "@/components/layout/BackLink";
import { AnalyticsOptOut } from "@/components/analytics-opt-out";

export const metadata = {
  title: "Privacidad · PickPal",
  description:
    "Cómo trata PickPal los datos personales tuyos y de las personas que añades.",
};

export default function PrivacyPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between px-6 py-5">
        <Link href="/" className="flex">
          <Logo />
        </Link>
      </header>

      <main className="mx-auto w-full max-w-2xl space-y-8 px-6 py-12">
        <div className="space-y-3">
          <h1 className="text-4xl font-medium">Privacidad</h1>
          <p className="text-sm text-foreground">
            Esta página describe en lenguaje llano qué datos guardamos, dónde
            van y qué puedes hacer con ellos.
          </p>
        </div>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Quién es el responsable</h2>
          <p className="text-sm text-foreground">
            PickPal es un proyecto personal de Jorge Molina Fuster, que es el
            responsable del tratamiento de los datos. Para cualquier cuestión
            de privacidad puedes escribirle a{" "}
            <a
              className="underline underline-offset-4"
              href="mailto:pickpal@jorgemolinafuster.com"
            >
              pickpal@jorgemolinafuster.com
            </a>
            .
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Qué datos guardamos</h2>
          <ul className="space-y-2 text-sm text-foreground list-disc pl-5">
            <li>
              <span className="text-foreground">Tu cuenta:</span> email y datos
              básicos que gestiona Clerk para autenticarte.
            </li>
            <li>
              <span className="text-foreground">
                Si te apuntas a la lista de espera:
              </span>{" "}
              tu email. Lo guarda Clerk, con la fecha en que te apuntaste y si
              ya tienes acceso, y solo lo usa para escribirte sobre tu plaza,
              como la invitación para crear la cuenta. No llega a nuestra base
              de datos.
            </li>
            <li>
              <span className="text-foreground">Tus seres queridos:</span> los
              datos que tú decides introducir sobre las personas a las que vas
              a regalar — nombre, relación, intereses, notas, tallas,
              alergias, fechas importantes y presupuestos.
            </li>
            <li>
              <span className="text-foreground">Tu historial de regalos</span>,
              las ideas que guardas o apuntas tú en cada ficha (con una foto,
              si la pegas o la subes; se reduce en tu navegador y pierde sus
              datos de ubicación) y las
              recomendaciones que la IA ha generado para ti.
            </li>
            <li>
              <span className="text-foreground">Tu lista:</span> lo que apuntas
              en &laquo;Mi lista&raquo; que te haría ilusión recibir, con quién
              la compartes y, en las listas que otras personas te comparten, lo
              que marcas para regalarles.
            </li>
            <li>
              <span className="text-foreground">Tus ajustes:</span>{" "}
              preferencias de notificaciones por correo, tiendas favoritas y qué
              fichas has ocultado o silenciado. El
              tema claro u oscuro se queda en tu navegador, no llega a nuestros
              servidores.
            </li>
            <li>
              <span className="text-foreground">
                Tus claves de acceso para otras apps,
              </span>{" "}
              si creas alguna en Ajustes: el nombre que le pones, qué puede
              hacer, en qué listas, cuándo caduca y cuándo se usó por última
              vez, más cuántas llamadas se han hecho hoy con tus claves. De la
              clave misma solo guardamos una huella que no sirve para usarla.
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">
            Para qué los usamos y con qué base legal
          </h2>
          <ul className="space-y-2 text-sm text-foreground list-disc pl-5">
            <li>
              <span className="text-foreground">Darte el servicio</span> —tu
              cuenta, tu libreta, las ideas de regalo, compartir fichas, tu
              lista y el acceso para otras apps que tú configures—: es la
              ejecución del contrato que aceptas al registrarte (art. 6.1.b del
              RGPD).
            </li>
            <li>
              <span className="text-foreground">La lista de espera:</span> la
              llevamos porque tú nos lo pides, como paso previo a abrirte una
              cuenta (art. 6.1.b).
            </li>
            <li>
              <span className="text-foreground">
                Los datos de tus seres queridos:
              </span>{" "}
              el interés legítimo, tuyo y nuestro, en ayudarte a recordar sus
              fechas y acertar con sus regalos (art. 6.1.f). Solo guardamos lo
              que tú decides apuntar y no lo usamos para nada más.
            </li>
            <li>
              <span className="text-foreground">Los avisos por correo de tus fechas y de lo nuevo en las listas que te comparten:</span>{" "}
              tu consentimiento (art. 6.1.a), que das al activarlos en Ajustes.
              Puedes retirarlo cuando quieras desactivándolos allí; cada correo
              trae el enlace. El correo que te avisa de que alguien te ha
              compartido su lista es parte del servicio de listas y no depende
              de ese interruptor.
            </li>
            <li>
              <span className="text-foreground">Seguridad y uso:</span> los
              límites diarios, los registros de errores y la analítica agregada
              de Vercel se basan en nuestro interés legítimo en evitar abusos y
              saber qué partes de la app se usan (art. 6.1.f).
            </li>
          </ul>
          <p className="text-sm text-foreground">
            Para crear la cuenta necesitas un email; todo lo demás es opcional.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Quién procesa esos datos</h2>
          <ul className="space-y-2 text-sm text-foreground list-disc pl-5">
            <li>
              <span className="text-foreground">Clerk</span> — autenticación,
              gestión de cuentas y la lista de espera. Su verificación anti-bot se carga desde
              Cloudflare, que ve tu IP cuando entras en las pantallas de acceso.
            </li>
            <li>
              <span className="text-foreground">Convex</span> — base de datos
              donde se guardan los seres queridos, eventos y ajustes.
            </li>
            <li>
              <span className="text-foreground">Vercel</span> — aloja la web y
              recoge una analítica de uso agregada que no usa cookies ni te
              identifica personalmente.
            </li>
            <li>
              <span className="text-foreground">Google (Gemini)</span> — genera
              las ideas de regalo. Cada vez que pulsas &laquo;generar
              ideas&raquo; recibe la ficha de ese ser querido: su nombre de pila
              (nunca los apellidos), la relación contigo, sus intereses y
              marcas favoritas, tus notas tal como las escribiste, las tallas,
              las alergias o restricciones, lo que no le gusta, el presupuesto,
              la ocasión, el historial de regalos anteriores con su reacción y
              el título de las ideas que te propuso y descartaste. Desde el 8 de
              diciembre de 2026, si es menor de edad y tienes apuntado su
              cumpleaños con año, recibe también una franja de edad aproximada
              (por ejemplo, &laquo;de 3 a 5 años&raquo;) para que las ideas le
              vayan bien a su edad: nunca su fecha de nacimiento ni su edad
              exacta. Google trata estos
              datos como encargado: no los usa para entrenar ni mejorar sus modelos
              y solo los conserva hasta 55 días para detectar abusos de su
              servicio; únicamente si sus sistemas marcan un posible abuso
              puede revisarlos personal autorizado de Google. Aun así, salen de
              PickPal: no escribas en las notas nada que no quieras compartir
              con Google.
            </li>
            <li>
              <span className="text-foreground">
                Anthropic (Claude), OpenAI (ChatGPT) o Google (Gemini) con tu
                propia clave
              </span>{" "}
              — solo si pones tu clave de API en Ajustes. Desde el 22 de
              diciembre de 2026 puedes hacerlo, y entonces la ficha que se
              describe arriba va al proveedor que elijas, con tu cuenta en vez
              de la de PickPal. Solo con tus propias fichas: en las que te
              comparten, las ideas se siguen generando con Gemini y la clave de
              PickPal, porque la ficha es de quien la creó y le toca a esa
              persona decidir a qué proveedor va. Al revés también: si
              compartes una ficha tuya, lo que escriban en ella las personas
              con las que la compartes (las notas, por ejemplo) va a tu
              proveedor cuando pides ideas con tu clave, y lo que tú escribas
              en una ficha que te comparten va al proveedor de su dueño si él
              usa la suya. Lo que ese proveedor haga con ella lo rigen tus
              condiciones con él, no las de PickPal: revísalas, porque en
              algunos planes gratuitos el proveedor puede usar lo que recibe
              para mejorar sus modelos. PickPal guarda tu clave cifrada, no la
              enseña nunca (solo sus cuatro últimos caracteres) y la usa solo
              cuando pides ideas. Guarda también tus topes de gasto y una
              estimación de lo que has gastado en el mes: la del mes anterior
              se borra la primera vez que pides ideas en el siguiente. Todo
              ello se borra al quitar la clave o al borrar tu cuenta.
            </li>
            <li>
              <span className="text-foreground">Resend</span> — envía los
              avisos de tus fechas y de las fichas que te han compartido, si
              activas las notificaciones, y el correo que te avisa de que
              alguien te ha compartido su lista. Para los primeros recibe tu email, el nombre del ser querido, el evento y
              su fecha y, si esa persona te ha compartido su lista, cuántas
              cosas de ella no ha marcado nadie todavía y cuántas de las
              que has marcado te quedan por comprar. También si ya has elegido
              regalo para esa fecha y cuántos te faltan por comprar. Son solo
              cifras: nunca cuáles son ni con quién los haces. Si alguien que
            te comparte su lista apunta cosas nuevas, el aviso lleva también
            su nombre y cuántas son. Para el segundo, tu email y el nombre y el email de quien
              te la comparte.
            </li>
            <li>
              <span className="text-foreground">
                El servicio de avisos de tu navegador
              </span>{" "}
              (Google, Apple o Mozilla, según tu móvil) — entrega los avisos en
              el móvil si enciendes «En este móvil». Recibe el aviso ya cifrado
              (el nombre del ser querido, el evento, cuántos días faltan y cuántos regalos te quedan por comprar; si alguien apunta algo en una lista que te comparte, su nombre y cuántas cosas; y si regalas algo a medias, el nombre de quien se apunta, lo compra o se quita, sin decir qué regalo es) y no
              puede leerlo. En PickPal guardamos la dirección de entrega que te
              da tu navegador, sin más datos del móvil, hasta que lo apagas,
              borras tu cuenta o el navegador la da de baja.
            </li>
            <li>
              <span className="text-foreground">Brandfetch</span> — busca la web
              oficial de las marcas favoritas que anotas, para poder enlazarte a
              su tienda. Solo recibe el nombre de la marca (p. ej.
              &laquo;Nike&raquo;), nunca datos de tu ser querido. Su servidor
              sirve además los logos que ves en las ideas, así que ve tu IP al
              cargarlos.
            </li>
            <li>
              <span className="text-foreground">Pexels</span> — pone las
              fotos que ilustran las ideas de regalo. Solo recibe búsquedas
              genéricas en inglés (p. ej. &laquo;wireless headphones&raquo;),
              nunca el nombre ni los datos de tu ser querido. Al mostrar las
              fotos, tu navegador las descarga directamente de sus
              servidores, que ven tu IP — como al cargar cualquier imagen
              externa.
            </li>
            <li>
              <span className="text-foreground">DiceBear</span> — genera los
              avatares ilustrados. No recibe el nombre ni la ficha de la
              persona, pero los rasgos que eliges para el dibujo (tono de piel,
              pelo, expresión) viajan en la dirección de la imagen. Tu navegador
              la carga directamente de sus servidores, que ven tu IP; en los
              correos de aviso la carga tu gestor de correo.
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">
            Transferencias fuera de la Unión Europea
          </h2>
          <p className="text-sm text-foreground">
            Clerk, Convex, Google, Vercel y Resend son empresas de Estados
            Unidos, así que tus datos pueden tratarse allí. Todas tienen al
            menos una de estas dos garantías: están adheridas al Marco de
            Privacidad de Datos UE-EE. UU., que la Comisión Europea declaró
            adecuado el 10 de julio de 2023, o han incorporado a su contrato
            las cláusulas contractuales tipo aprobadas por la Comisión. Si
            quieres una copia de esas cláusulas, pídenosla en el contacto de
            abajo.
          </p>
        </section>

        <section className="space-y-3 rounded-xl border border-border/60 p-5">
          <h2 className="text-xl font-medium">
            Importante: datos de otras personas
          </h2>
          <p className="text-sm text-foreground">
            Cuando añades a alguien como &laquo;ser querido&raquo;, estás
            guardando datos de un tercero que probablemente no es usuario de
            PickPal y no ha dado su consentimiento aquí.
          </p>
          <p className="text-sm text-foreground">
            Eres tú quien decide qué información introducir y eres
            responsable de que esa persona sepa que estás usando un servicio
            como este para acordarte de sus fechas y pensar en regalos. Si
            alguien te pide quitar sus datos, puedes hacerlo desde su ficha o
            eliminando tu cuenta entera.
          </p>
          <p className="text-sm text-foreground">
            <span className="text-foreground">
              Si alguien te ha añadido a PickPal
            </span>{" "}
            y quieres saber qué datos tuyos hay, oponerte a que se usen o que
            los borremos, escribe a{" "}
            <a
              className="underline underline-offset-4"
              href="mailto:pickpal@jorgemolinafuster.com"
            >
              pickpal@jorgemolinafuster.com
            </a>
            . Para encontrarlos nos ayuda saber tu nombre y, si lo sabes, quién
            te añadió. Te responderemos en un plazo máximo de un mes. Esta
            página es pública para que puedas leerla sin tener cuenta.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">
            Compartir con otra persona usuaria de PickPal
          </h2>
          <p className="text-sm text-foreground">
            Puedes compartir la ficha de un ser querido con otra persona que
            tenga cuenta en PickPal — por ejemplo, un hermano con el que
            coordinas los regalos de vuestros padres. Antes de compartir, la
            propia pantalla te dice qué va a poder ver: la ficha entera,
            incluidas las <strong>alergias o restricciones</strong>, que
            pueden ser un dato de salud.
          </p>
          <p className="text-sm text-foreground">
            Quien recibe el acceso ve y edita la ficha igual que tú: intereses,
            marcas favoritas, notas, tallas, alergias, fechas, historial de
            regalos e ideas guardadas — estas dos últimas quedan con la
            autoría de quien las añadió. Las tandas de ideas que genera la IA
            <strong> no</strong> se comparten: cada persona genera y ve las
            suyas. Si tiene activados los avisos por correo, también le llegan
            los de las fechas de esa ficha, con la antelación que haya elegido
            en sus Ajustes. Lo que no se comparte es la relación: cada uno
            dice qué es esa persona para él, y es la que se usa al pedir sus
            ideas. Para avisarle de que le has compartido fichas, PickPal le
            enseña tu nombre de pila. Si marcas una idea de la ficha con «Lo
            regalo yo» o «Me apunto», quienes la tienen ven que la regalas tú,
            con tu nombre de pila, y cuánto pondrían si se apuntan. Quienes la
            regaláis veis además si está comprada, quién la compró y entre
            cuántos la pagáis. La marca se quita si dejas la ficha o cierras la
            cuenta.
          </p>
          <p className="text-sm text-foreground">
            Solo quien creó la ficha puede compartirla o borrarla para todos.
            Quien la recibe compartida puede dejar de verla cuando quiera, sin
            que desaparezca para el resto. Si quien la creó cierra su cuenta,
            la ficha no se borra: pasa a ser de la persona invitada más
            antigua, para no borrarle sus datos por una decisión que no tomó
            ella.
          </p>
          <p className="text-sm text-foreground">
            Al compartir una ficha o tu lista, PickPal te sugiere a quien ya
            compartes algo contigo o con quien tú compartes algo, con su nombre
            de la cuenta y su email. Nunca a los demás lectores de una lista
            ajena. Si el email que escribes no tiene cuenta, puedes mandarle tú
            una invitación desde tu móvil: PickPal no le escribe ni guarda ese
            email.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Tu lista</h2>
          <p className="text-sm text-foreground">
            En &laquo;Mi lista&raquo; apuntas lo que te haría ilusión recibir:
            qué es y, si quieres, un enlace, un precio aproximado, una nota, una
            foto y si es de lo que más ilusión te haría (hasta cinco cosas).
            También puedes dejar una nota para todos los que la leen y tu
            cumpleaños (día y mes, sin año). Las fotos se reducen en tu
            navegador antes de subirlas, y al hacerlo pierden los datos que
            lleva el archivo, como la ubicación donde se hicieron; si la foto la
            pone una app con una clave tuya, esos datos los quita PickPal antes
            de ponerla, y lo que esa app suba y no llegue a poner se borra en
            unos días. Se guardan en Convex y se borran al quitarlas, al borrar
            la cosa o al cerrar tu cuenta. Si traes una lista pegada de
            otra app, de una nota o de un mensaje, se lee en tu navegador: a
            PickPal solo llega lo que eliges apuntar. Solo la ven las
            personas con cuenta en PickPal a las que tú invitas, hasta un
            máximo de 20, y las apps a las que tú des una clave que la cubra
            (ver &laquo;Acceso para otras apps&raquo;). Junto a la lista ven tu nombre y tu email, para saber
            quién se la comparte. Ninguna sabe quién más la lee. Al invitar a
            alguien le llega un correo que le avisa, con tu nombre y tu email:
            como mucho uno cada 30 días por persona, aunque vuelvas a invitarla.
            PickPal nunca abre los enlaces que apuntas: solo los guarda. Si
            usas el botón &laquo;Apuntar en PickPal&raquo; en una tienda, es tu
            navegador el que lee esa página y rellena el formulario; a PickPal
            solo llega lo que apuntas.
          </p>
          <p className="text-sm text-foreground">
            Quien la lee puede marcar lo que va a regalarte.{" "}
            <strong>Tú no ves esas marcas</strong>, ni en la app ni en el
            archivo de &laquo;Descargar mis datos&raquo;: son de quien las hace,
            y enseñártelas estropearía la sorpresa. Puedes quitarle el acceso a
            cualquiera cuando quieras, y sus marcas se borran con él.
          </p>
          <p className="text-sm text-foreground">
            Si borras algo que alguien ya había marcado, esa persona sigue
            viendo una copia (qué era, el enlace y la nota) hasta que quita su
            marca; si lo quitas con &laquo;Ya lo tengo&raquo;, la copia le dice
            también que ya lo tienes. Y si alguien apunta en su historial de regalos que te regaló
            algo de tu lista, esa entrada es de su libreta: no se borra con el
            elemento ni con tu cuenta.
          </p>
          <p className="text-sm text-foreground">
            Tu lista no se envía a Google Gemini. Si alguien apunta en su
            historial que te regaló algo de ella, ese título pasa a su libreta
            y, como el resto de su historial, puede enviarse a Google Gemini
            cuando pida ideas para ti. Fuera de eso y de lo que tú mandes a
            otra app con una clave, de lo que apuntas solo salen de PickPal
            unas cifras: el correo de aviso de quien te tiene en
            su libreta puede decir cuántas cosas de tu lista no ha marcado
            nadie y cuántas le quedan a esa persona por comprar, y el de quien lee tu lista,
            cuántas cosas nuevas has apuntado. Nunca cuáles. Si cierras tu cuenta, tu lista se borra entera, con
            sus accesos y sus marcas, y no pasa a nadie.
          </p>
          <p className="text-sm text-foreground">
            En las listas que te comparten, tu navegador recuerda qué fue lo
            último que viste de cada una para señalarte lo nuevo. Se guarda
            solo en ese navegador, no llega a PickPal y quien escribió la lista
            no sabe cuándo la miras. El precio que veas en su lista se compara
            con tu presupuesto también en tu navegador.
          </p>
          <p className="text-sm text-foreground">
            Si no quieres más listas de alguien, puedes decirlo al dejar la
            suya: sus invitaciones dejarán de llegarte y a esa persona no se le
            avisa de nada. Lo deshaces en Ajustes. Lo que marques puedes
            asociarlo a una fecha de su ficha y decir si ya lo has comprado y
            entre cuántos lo pagáis; eso también es solo tuyo.
          </p>
          <p className="text-sm text-foreground">
            Si alguien te comparte su lista, te llega un correo que te avisa
            (como mucho uno cada 30 días por persona), y lo que marcas no lo ve
            quien la escribió. Si dejas una lista o te quitan el acceso, tus marcas se
            borran.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">
            Listas que llevas para otra persona
          </h2>
          <p className="text-sm text-foreground">
            Puedes llevar hasta cinco listas para quien no tiene cuenta, casi
            siempre un niño: lo que le haría ilusión, para que su familia lo
            vea y marque lo que va a regalar. Esa persona no tiene cuenta ni
            entra nunca en PickPal. De ella solo guardamos lo que tú apuntas: su
            nombre de pila, las cosas de la lista y, si quieres, una nota y su
            cumpleaños (día y mes, sin año). No pedimos su edad.
          </p>
          <p className="text-sm text-foreground">
            Son datos de esa persona, no tuyos. Los tratamos con base en el
            interés legítimo (art. 6.1.f del RGPD): el tuyo y el de su familia en
            no repetir regalos, pesado a favor de esa persona, y más si es menor.
            Por eso guardamos lo mínimo, y la lista no se envía a Google Gemini
            (como en la tuya, si alguien pasa a su historial algo que le
            regaló, ese título puede ir a Gemini cuando pida ideas para ella).
            Solo la ven las personas con cuenta a las que la compartes, hasta
            20, y ninguna sabe quién más la lee. Tú ves qué está cogido, nunca
            quién lo regala; si solo la lee una persona, lo puedes deducir. Las
            fotos tienen que ser de las cosas, no de la persona.
          </p>
          <p className="text-sm text-foreground">
            Si le das a una app una clave que cubra una de estas listas, esa app
            (y, si es un asistente de IA, su proveedor) recibe lo que hay en
            ella y el nombre de pila de la persona. Lo decides tú, en su
            nombre: dale una clave solo si te parece bien que esos datos
            lleguen allí.
          </p>
          <p className="text-sm text-foreground">
            Si borras una de estas listas o cierras tu cuenta, se borra entera,
            con sus accesos y sus marcas, y no pasa a nadie. Si eres su madre,
            padre o tutor y quieres que se borre una lista que lleva otra
            persona, escríbenos a la dirección de contacto del final con el
            nombre de quien la lleva y el de la persona para la que es.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Acceso para otras apps</h2>
          <p className="text-sm text-foreground">
            En Ajustes puedes crear claves para que un script o un asistente de
            IA que tú elijas (por ejemplo, para traer una lista de otra app)
            lea o apunte en &laquo;Mi lista&raquo; y en las listas que llevas.
            Cada clave solo puede lo que marques (ver, apuntar o borrar), en
            las listas que marques, y caduca como mucho al año. No da acceso a
            tus seres queridos, a quién lee tus listas ni a lo que han marcado
            otros.
          </p>
          <p className="text-sm text-foreground">
            Lo que esa app lee de tus listas sale de PickPal porque tú se lo
            pides con tu clave, igual que cuando descargas tus datos: PickPal
            no le manda nada por su cuenta. Desde ahí se rige por las
            condiciones de esa app y, si es un asistente de IA, por las de su
            proveedor. Puedes revocar una clave cuando quieras y deja de
            funcionar en ese momento. Las claves salen en &laquo;Descargar mis
            datos&raquo; (sin la clave) y se borran al quitarlas o al cerrar tu
            cuenta.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Cookies</h2>
          <p className="text-sm text-foreground">
            Solo usamos cookies técnicas necesarias para mantener tu sesión
            iniciada (las gestiona Clerk). No usamos cookies de publicidad ni de
            seguimiento, así que no hace falta un banner de cookies. Tu
            navegador también guarda, sin cookies, el interruptor de aquí abajo,
            el tema claro u oscuro y lo último que viste de cada lista que te
            comparten. Mientras está abierta la pestaña guarda además si ya
            viste la animación de entrada y, si llegas desde el botón de una
            tienda o desde «Compartir» del móvil sin haber iniciado sesión, lo
            que ibas a apuntar (media hora como mucho). Nada de
            eso sale de tu navegador, salvo lo que acabes apuntando, y al cerrar sesión desde
            Ajustes se borra lo que recordaba de las listas.
          </p>
          <p className="text-sm text-foreground">
            La analítica de Vercel funciona sin cookies y solo cuenta visitas
            de forma agregada, sin identificarte. Si no quieres que cuente las
            tuyas, desactiva &laquo;Contar mis visitas&raquo; aquí abajo, o
            activa en tu navegador la señal &laquo;Global Privacy
            Control&raquo; o &laquo;No rastrear&raquo;. En los dos casos tu
            visita no se registra.
          </p>
          <AnalyticsOptOut />
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Cuánto lo conservamos</h2>
          <p className="text-sm text-foreground">
            Todo lo que guardas se conserva mientras tu cuenta esté activa. Si
            eliminas tu cuenta, se borra de nuestra base de datos en ese mismo
            momento, sin periodo de gracia; las copias de seguridad de nuestros
            proveedores pueden tardar algo más en reciclarse. Google conserva
            hasta 55 días lo que recibe para generar ideas, solo para detectar
            abusos; lo que se envió a Resend para escribir un correo se rige
            por su propia política de conservación.
          </p>
          <p className="text-sm text-foreground">
            Excepción: si habías compartido una ficha con otra persona
            usuaria, esa ficha no se borra al cerrar tu cuenta — pasa a ser de
            esa persona, para no borrarle sus propios datos por una decisión
            que no tomó ella. Por el mismo motivo, lo que añadiste a fichas
            que otras personas compartieron contigo (entradas del historial e
            ideas guardadas) se queda en esas fichas, sin tu nombre ni tu
            email.
          </p>
          <p className="text-sm text-foreground">
            Tu lista no tiene esa excepción: al cerrar la cuenta se borra
            entera. Lo único que sobrevive son las entradas que otras personas
            hayan apuntado en su propio historial de regalos.
          </p>
          <p className="text-sm text-foreground">
            Si te apuntas a la lista de espera, Clerk conserva tu entrada (tu
            email, la fecha y si ya tienes acceso) mientras exista la lista. Si
            quieres salir antes de tener acceso, escríbenos y la borramos.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Menores</h2>
          <p className="text-sm text-foreground">
            PickPal es solo para mayores de 18 años. Si detectamos la cuenta de
            un menor, la eliminaremos. Que un adulto pueda llevar la lista de un
            niño no cambia esto: el niño no tiene cuenta ni la usa.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Tus derechos</h2>
          <p className="text-sm text-foreground">
            Como titular de los datos tienes derecho de acceso, rectificación,
            supresión, oposición, limitación del tratamiento y portabilidad.
            Puedes ejercerlos así:
          </p>
          <ul className="space-y-2 text-sm text-foreground list-disc pl-5">
            <li>
              <span className="text-foreground">Acceso y modificación:</span>{" "}
              todos tus datos son visibles y editables desde la app.
            </li>
            <li>
              <span className="text-foreground">Borrado:</span> en{" "}
              <Link
                href="/settings"
                className="underline underline-offset-2 hover:text-foreground"
              >
                Ajustes
              </Link>{" "}
              tienes &laquo;Eliminar mi cuenta&raquo;, que borra de forma
              permanente tus datos en PickPal y cierra tu cuenta, con las
              excepciones de las fichas compartidas que explica
              &laquo;Cuánto lo conservamos&raquo;.
            </li>
            <li>
              <span className="text-foreground">Exportación:</span> en{" "}
              <Link className="underline underline-offset-4" href="/settings">
                Ajustes
              </Link>{" "}
              tienes &laquo;Descargar mis datos&raquo;, que te da un archivo JSON
              con todo lo que guardamos de ti.
            </li>
            <li>
              <span className="text-foreground">
                Oposición y limitación:
              </span>{" "}
              para cualquier otro derecho, escríbenos al contacto de abajo.
            </li>
          </ul>
          <p className="text-sm text-foreground">
            Si crees que no hemos atendido bien tus derechos, puedes reclamar
            ante la{" "}
            <a
              href="https://www.aepd.es"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              Agencia Española de Protección de Datos
            </a>
            .
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Cambios en esta política</h2>
          <p className="text-sm text-foreground">
            Si cambiamos algo importante (un dato nuevo, un proveedor nuevo,
            para qué usamos tus datos o quién puede verlos), lo publicamos en
            esta página y te escribimos al correo de tu cuenta al menos 15 días
            antes de que entre en vigor. Si no estás de acuerdo, puedes usar
            &laquo;Eliminar mi cuenta&raquo; en Ajustes antes de esa fecha. Los
            retoques que no cambian nada de eso, como aclarar una frase, solo
            cambian la fecha de abajo.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-medium">Contacto</h2>
          <p className="text-sm text-foreground">
            Para cualquier duda sobre tus datos, o para ejercer cualquiera de
            los derechos de arriba, escribe a{" "}
            <a
              className="underline underline-offset-4"
              href="mailto:pickpal@jorgemolinafuster.com"
            >
              pickpal@jorgemolinafuster.com
            </a>
            . Respondemos en un plazo máximo de un mes.
          </p>
        </section>

        <p className="text-xs text-muted-foreground">
          Última actualización: 2 de enero de 2027.
        </p>
      </main>

      <footer className="px-6 py-8 text-center text-xs text-muted-foreground">
        <BackLink fallbackHref="/" icon={false} />
      </footer>
    </div>
  );
}
