import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "@/features/auth/LoginForm";

export default async function LoginPage() {
  // Sem loading.tsx neste segmento, a abertura direta pode responder com
  // o redirect HTTP antes de enviar qualquer HTML da tela de login.
  if (await getCurrentUser()) redirect("/mesas");

  return <LoginForm redirectTo="/mesas" context="prod" />;
}
