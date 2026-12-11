import { NextResponse } from "next/server";
import { IntercomClient } from "intercom-client";

// "Contact support" form → opens a conversation in the Intercom inbox.
const intercom = new IntercomClient({
  token: process.env.INTERCOM_ACCESS_TOKEN!,
});

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { message } = await req.json();
  if (!message) {
    return NextResponse.json({ error: "message is required" }, { status: 400 });
  }

  const conversation = await intercom.conversations.create({
    from: { type: "user", id: session.user.id },
    body: message,
  });

  return NextResponse.json({ conversationId: conversation.conversation_id });
}
