import corsHeaders from "@/lib/cors";
import { getClientPromise } from "@/lib/mongodb";
import { verifyAuth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";

export async function OPTIONS(req) {
  return new Response(null, {
    status: 200,
    headers: corsHeaders,
  });
}

export async function GET(req) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ message: "Unauthorized" }, {
      status: 401,
      headers: corsHeaders
    });
  }

  try {
    const client = await getClientPromise();
    const db = client.db("library");

    let filter = {};

    // Normal users only see their own borrow requests
    if (user.role !== "ADMIN") {
      filter.userId = user.id;
    }

    const requests = await db.collection("borrows").find(filter).sort({ createdAt: -1 }).toArray();
    return NextResponse.json(requests, {
      headers: corsHeaders
    });
  } catch (error) {
    return NextResponse.json({ message: error.toString() }, {
      status: 500,
      headers: corsHeaders
    });
  }
}

export async function POST(req) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ message: "Unauthorized" }, {
      status: 401,
      headers: corsHeaders
    });
  }

  // Only USER role can create borrow requests (not ADMIN)
  if (user.role !== "USER") {
    return NextResponse.json({ message: "Forbidden" }, {
      status: 403,
      headers: corsHeaders
    });
  }

  try {
    const data = await req.json();
    const { bookId, targetDate } = data;

    if (!bookId || !targetDate) {
      return NextResponse.json({ message: "Missing required fields (bookId, targetDate)" }, {
        status: 400,
        headers: corsHeaders
      });
    }

    const client = await getClientPromise();
    const db = client.db("library");

    // Verify the book exists and is not deleted
    let objectId;
    try {
      objectId = new ObjectId(bookId);
    } catch (e) {
      return NextResponse.json({ message: "Invalid book ID" }, {
        status: 400,
        headers: corsHeaders
      });
    }

    const book = await db.collection("books").findOne({ _id: objectId, status: { $ne: "DELETED" } });
    if (!book) {
      return NextResponse.json({ message: "Book not found or deleted" }, {
        status: 404,
        headers: corsHeaders
      });
    }

    // Check quantity
    if (book.quantity <= 0) {
      // Create request with CLOSE-NO-AVAILABLE-BOOK status
      const result = await db.collection("borrows").insertOne({
        userId: user.id,
        userEmail: user.email,
        bookId: bookId,
        bookTitle: book.title,
        createdAt: new Date(),
        targetDate: new Date(targetDate),
        status: "CLOSE-NO-AVAILABLE-BOOK"
      });
      return NextResponse.json({
        id: result.insertedId,
        message: "No available copies",
        status: "CLOSE-NO-AVAILABLE-BOOK"
      }, {
        status: 201,
        headers: corsHeaders
      });
    }

    const result = await db.collection("borrows").insertOne({
      userId: user.id,
      userEmail: user.email,
      bookId: bookId,
      bookTitle: book.title,
      createdAt: new Date(),
      targetDate: new Date(targetDate),
      status: "INIT"
    });

    return NextResponse.json({
      id: result.insertedId,
      message: "Borrow request created"
    }, {
      status: 201,
      headers: corsHeaders
    });
  } catch (error) {
    return NextResponse.json({ message: error.toString() }, {
      status: 500,
      headers: corsHeaders
    });
  }
}

export async function PATCH(req) {
  const user = await verifyAuth();
  if (!user) {
    return NextResponse.json({ message: "Unauthorized" }, {
      status: 401,
      headers: corsHeaders
    });
  }

  try {
    const data = await req.json();
    const { requestId, status } = data;

    if (!requestId || !status) {
      return NextResponse.json({ message: "Missing required fields" }, {
        status: 400,
        headers: corsHeaders
      });
    }

    const validStatuses = ["INIT", "CLOSE-NO-AVAILABLE-BOOK", "ACCEPTED", "CANCEL-ADMIN", "CANCEL-USER"];
    if (!validStatuses.includes(status)) {
      return NextResponse.json({ message: "Invalid status" }, {
        status: 400,
        headers: corsHeaders
      });
    }

    let objectId;
    try {
      objectId = new ObjectId(requestId);
    } catch (e) {
      return NextResponse.json({ message: "Invalid request ID" }, {
        status: 400,
        headers: corsHeaders
      });
    }

    const client = await getClientPromise();
    const db = client.db("library");

    const borrowRequest = await db.collection("borrows").findOne({ _id: objectId });
    if (!borrowRequest) {
      return NextResponse.json({ message: "Request not found" }, {
        status: 404,
        headers: corsHeaders
      });
    }

    // State machine: only transitions FROM "INIT" are allowed
    const validTransitions = {
      "INIT": ["ACCEPTED", "CANCEL-ADMIN", "CANCEL-USER", "CLOSE-NO-AVAILABLE-BOOK"]
    };

    const allowedNextStatuses = validTransitions[borrowRequest.status];
    if (!allowedNextStatuses || !allowedNextStatuses.includes(status)) {
      return NextResponse.json({ message: "Invalid status transition" }, {
        status: 400,
        headers: corsHeaders
      });
    }

    // Only ADMIN can set ACCEPTED, CANCEL-ADMIN, or CLOSE-NO-AVAILABLE-BOOK
    if ((status === "ACCEPTED" || status === "CANCEL-ADMIN" || status === "CLOSE-NO-AVAILABLE-BOOK") && user.role !== "ADMIN") {
      return NextResponse.json({ message: "Forbidden" }, {
        status: 403,
        headers: corsHeaders
      });
    }

    // Only the request owner can set CANCEL-USER
    if (status === "CANCEL-USER" && borrowRequest.userId !== user.id) {
      return NextResponse.json({ message: "Forbidden" }, {
        status: 403,
        headers: corsHeaders
      });
    }

    await db.collection("borrows").updateOne(
      { _id: objectId },
      { $set: { status: status } }
    );

    return NextResponse.json({ message: "Request status updated" }, {
      headers: corsHeaders
    });
  } catch (error) {
    return NextResponse.json({ message: error.toString() }, {
      status: 500,
      headers: corsHeaders
    });
  }
}