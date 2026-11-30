import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { loadSettings } from "@/lib/settings";
import LoginForm from "./LoginForm";

export const metadata = { title: "Нэвтрэх · Science Spark" };

export default async function LoginPage() {
  if (await getUser()) redirect("/");
  return <LoginForm open={(await loadSettings()).registrationOpen} />;
}
