import type { Metadata } from 'next';
import Link from 'next/link';

import { DocPage } from '@/components/DocPage';
import { getSupabase } from '@/lib/data';
import { LEGAL } from '@/lib/legal';

import { DeleteAccount } from './DeleteAccount';

export const metadata: Metadata = {
  title: 'Eliminar tu cuenta · Fiaka',
  description: 'Cómo eliminar tu cuenta de Fiaka y todos tus datos.',
};

// Pública a propósito: Google Play pide una dirección para pedir la baja sin tener la app.
export default async function EliminarCuentaPage() {
  const { data: { user } } = await (await getSupabase()).auth.getUser();

  return (
    <DocPage>
      <div className="eyebrow">Tu cuenta</div>
      <h1>Eliminar tu cuenta de Fiaka</h1>
      <p className="lead">
        Podés eliminar tu cuenta y todos tus datos cuando quieras, desde la app o desde esta página. Es inmediato y no se puede deshacer.
      </p>

      <section className="panel doc-action" aria-label="Eliminar desde la web">
        {user ? (
          <DeleteAccount email={user.email ?? ''} />
        ) : (
          <>
            <p>Iniciá sesión con tu cuenta de Fiaka para eliminarla desde acá.</p>
            <Link className="btn primary" href="/login?next=/eliminar-cuenta">Iniciar sesión</Link>
          </>
        )}
      </section>

      <h2>Desde la app</h2>
      <ol>
        <li>Abrí Fiaka y entrá a <b>Perfil</b>.</li>
        <li>Bajá hasta el final y tocá <b>Eliminar cuenta</b>.</li>
        <li>Confirmá las dos veces.</li>
      </ol>

      <h2>Qué se borra</h2>
      <ul>
        <li>Tu perfil: nombre, email, foto y preferencias.</li>
        <li>Todos tus movimientos, también los que estaban en la papelera.</li>
        <li>Tus cuentas, tarjetas, compras en cuotas, recurrentes, presupuestos y objetivos.</li>
        <li>Tus avisos y la conexión con Gmail, si la tenías.</li>
      </ul>

      <h2>Si compartís un hogar</h2>
      <ul>
        <li>Los gastos que cargaste en el hogar se borran; los de los demás miembros quedan.</li>
        <li>Si administrabas el hogar, pasa al miembro que lleva más tiempo. Si eras el único, se borra el hogar con su foto.</li>
        <li>Los pagos entre ustedes («Saldar») quedan anotados en las cuentas de los demás, porque es plata que se movió en sus cuentas.</li>
      </ul>

      <h2>Qué puede quedar</h2>
      <p>
        Las copias de seguridad automáticas de nuestro proveedor de base de datos se renuevan solas: tus datos desaparecen de ellas como
        máximo a los 30 días. No guardamos ninguna otra copia.
      </p>

      <h2>Si no podés entrar</h2>
      <p>
        Escribinos desde el email de tu cuenta a <b>{LEGAL.contacto}</b> pidiendo la baja. La hacemos en un máximo de 5 días hábiles,
        como indica la Ley 25.326 de Protección de Datos Personales.
      </p>
    </DocPage>
  );
}
