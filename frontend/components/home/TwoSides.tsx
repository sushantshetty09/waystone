import Link from "next/link";

export default function TwoSides() {
  return (
    <section className="bg-[#17191b] text-[#f1f3f2]">
      <div className="wrap grid gap-14 py-20 sm:py-28 md:grid-cols-2 md:gap-20">
        <div>
          <h2 className="title">For the driver, one button.</h2>
          <p className="mt-5 text-lg text-[#bdc3c1]">
            The link arrives on WhatsApp or SMS and opens in the phone&apos;s browser. There is no app to
            install and no account to make. Positions go out every 10 seconds, and in a dead zone they
            wait on the phone until the signal returns.
          </p>
        </div>
        <div>
          <h2 className="title">For dispatch, one map.</h2>
          <p className="mt-5 text-lg text-[#bdc3c1]">
            The control tower shows every shipment, the path each truck actually drove, and where it left
            the planned route. Ask the built-in assistant about any shipment and it replies with likely
            causes and next steps.
          </p>
          <Link href="/shipment/new" className="btn btn-primary mt-7">Create a shipment</Link>
        </div>
      </div>
    </section>
  );
}
