"use client";
import { useState } from "react";

const properties = [
  { name: "Azure Bay Resort", place: "Goa, India", rating: "4.8", price: "₹5,400", image: "Oceanfront escape" },
  { name: "Mountain Pine Lodge", place: "Manali, India", rating: "4.6", price: "₹4,200", image: "Alpine retreat" },
  { name: "Royal Palm Hotel", place: "Jaipur, India", rating: "4.7", price: "₹3,800", image: "Heritage stay" }
];

export default function Home() {
  const [destination, setDestination] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [searched, setSearched] = useState(false);
  const visible = properties.filter(p => !destination || p.place.toLowerCase().includes(destination.toLowerCase()));

  return <main className="shell">
    <nav className="nav" aria-label="Main navigation">
      <div className="brand">Trip<span>Sphere</span></div>
      <div className="navlinks"><a href="#stays">Stays</a><a href="#trips">My trips</a><a href="#portal">Property portal</a><button className="button">Sign in</button></div>
    </nav>
    <section className="hero">
      <div className="hero-inner">
        <h1>Find your next escape.</h1>
        <form className="search" onSubmit={e => { e.preventDefault(); setSearched(true); }}>
          <div className="field"><label htmlFor="destination">Destination</label><input id="destination" value={destination} onChange={e => setDestination(e.target.value)} placeholder="Where do you want to go?" /></div>
          <div className="field"><label htmlFor="checkin">Check in</label><input id="checkin" type="date" value={checkIn} onChange={e => setCheckIn(e.target.value)} /></div>
          <div className="field"><label htmlFor="checkout">Check out</label><input id="checkout" type="date" value={checkOut} onChange={e => setCheckOut(e.target.value)} /></div>
          <button className="button" type="submit">Search stays</button>
        </form>
      </div>
    </section>
    <section className="section" id="stays">
      <h2>{searched ? "Available stays" : "Popular stays"}</h2>
      {searched && (!checkIn || !checkOut) ? <p role="alert">Please select both check-in and check-out dates.</p> : null}
      <div className="cards">
        {visible.map(p => <article className="card" key={p.name}>
          <div className="card-image">{p.image}</div>
          <div className="card-body"><span className="rating">★ {p.rating}</span><h3>{p.name}</h3><p>{p.place}</p><span className="price">{p.price}</span> / night</div>
        </article>)}
      </div>
      {visible.length === 0 ? <p>No properties match this destination.</p> : null}
    </section>
  </main>;
}
