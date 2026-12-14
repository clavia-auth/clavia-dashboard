import type { Metadata } from "next";

import { Restricted } from "@/components/app/restricted";
import { Button, Card, EmptyState } from "@/components/clavia";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { applicationById } from "../data";
import { SignInMethodsForm } from "./sign-in-methods-form";

export const metadata: Metadata = { title: "Sign-in methods" };

/**
 * The ways people may sign in to the application: one switch per sign-in method, each with its kind and its state,
 * so a method offered here that cannot work (Off, or Needs setup) is seen where it is offered.
 */
export default async function ApplicationSignInMethodsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { operator, api } = await signedIn();
  const { clientId } = await params;
  const client = await applicationById(clientId);
  if (!client.is_first_party) {
    return (
      <Card>
        <EmptyState
          title="The domain sign-in methods"
          action={
            operator.can("read:connections") ? <Button href="/connections">Open Sign-in methods</Button> : undefined
          }
        >
          A third-party application offers the sign-in methods marked as domain methods, and no others. They are chosen
          on each method&apos;s page, for every third-party application at once.
        </EmptyState>
      </Card>
    );
  }
  if (!operator.can("read:connections")) {
    return <Restricted scope="read:connections" what="sign-in methods" />;
  }
  const connections = await load(api.connections.list());

  return (
    <SignInMethodsForm
      key={client.connections.join(" ")}
      clientId={client.client_id}
      name={client.name}
      connections={connections}
      enabled={client.connections}
      editable={operator.can("update:clients")}
    />
  );
}
