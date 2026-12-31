
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";



type TelegramUser = {
  id: number;
  first_name?: string;
  last_name?: string;
};

type TelegramMessage = {
  text?: string;
  chat: { id: number };
  from: TelegramUser;
};

type TelegramUpdate = {
  message?: TelegramMessage;
  callback_query?: {
    id: string;
    data?: string;
    from: TelegramUser;
    message?: {
      chat: { id: number };
    };
  };
};

async function sendTelegramMessage(
  chatId: number,
  text: string,
  keyboard?: object
) {
  const token = process.env.TELEGRAM_BOT_TOKEN;

  if (!token) {
    throw new Error("Telegram bot token is missing.");
  }

  const response = await fetch(
    `https://api.telegram.org/bot${token}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        reply_markup: keyboard,
      }),
    }
  );

  if (!response.ok) {
    throw new Error("Telegram message could not be sent.");
  }
}

async function showProducts(chatId: number) {
  const supabase = createAdminClient();

  const { data: products, error } = await supabase
    .from("products")
    .select("name, price, stock, category")
    .eq("is_active", true)
    .order("name")
    .limit(30);

  if (error) {
    throw new Error("Could not load products.");
  }

  if (!products || products.length === 0) {
    await sendTelegramMessage(
      chatId,
      "Sorry, there are currently no products available."
    );
    return;
  }

  const productList = products.map((product, index) => {
    const name = String(product.name).replace(/\s+/g, " ").slice(0, 100);
    const availability =
      product.stock > 0
        ? `Available stock: ${product.stock}`
        : "Currently out of stock";

    return (
      `${index + 1}. ${name}\n` +
      `Price: ₹${Number(product.price).toFixed(2)}\n` +
      `${availability}`
    );
  });

  await sendTelegramMessage(
    chatId,
    `🛍️ OUR SHOP PRODUCTS\n\n${productList.join("\n\n")}\n\n` +
      "To place an order, please contact the shopkeeper for now."
  );
}

export async function POST(request: NextRequest) {
  try {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    const receivedSecret = request.headers.get(
      "x-telegram-bot-api-secret-token"
    );

    if (!expectedSecret || receivedSecret !== expectedSecret) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const update = (await request.json()) as TelegramUpdate;

    if (update.callback_query) {
      const callback = update.callback_query;

      if (callback.data === "products" && callback.message) {
        const token = process.env.TELEGRAM_BOT_TOKEN;

        await fetch(
          `https://api.telegram.org/bot${token}/answerCallbackQuery`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ callback_query_id: callback.id }),
          }
        );

        await showProducts(callback.message.chat.id);
      }

      return NextResponse.json({ ok: true });
    }

    const message = update.message;

    if (!message) {
      return NextResponse.json({ ok: true });
    }

    const chatId = message.chat.id;
    const text = (message.text ?? "").trim().toLowerCase();

    if (text.startsWith("/start")) {
      const supabase = createAdminClient();

      const customerName =
        [message.from.first_name, message.from.last_name]
          .filter(Boolean)
          .join(" ") || "Telegram Customer";

      const { error } = await supabase
        .from("customers")
        .upsert(
          {
            telegram_id: String(message.from.id),
            name: customerName,
          },
          { onConflict: "telegram_id" }
        );

      if (error) {
        console.error("Supabase customer registration error:", {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });

  throw new Error("Customer registration failed.");
      }

      await sendTelegramMessage(
        chatId,
        `👋 Welcome to Smart Shop Manager, ${customerName}!\n\n` +
          "Welcome to our online shop. You can browse the available products below.",
        {
          inline_keyboard: [
            [
              {
                text: "🛍️ View Products",
                callback_data: "products",
              },
            ],
          ],
        }
      );
    } else if (text === "/products") {
      await showProducts(chatId);
    } else if (text === "/help") {
      await sendTelegramMessage(
        chatId,
        "Available commands:\n/start - Start shopping\n/products - View products\n/help - Show help"
      );
    } else {
      await sendTelegramMessage(
        chatId,
        "Welcome! Send /start to begin or /products to view our products."
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Telegram webhook error:", error);

    return NextResponse.json(
      { error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}
