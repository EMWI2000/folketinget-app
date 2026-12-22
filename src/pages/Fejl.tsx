import { Hoved } from '../components/Hoved'

/** Vises, når en side eller dens tal ikke kunne hentes */
export default function Fejl() {
  return (
    <main>
      <Hoved titel="Siden kunne ikke vises" fund="Tallene kunne ikke hentes. Det kan skyldes forbindelsen, eller at siden lige er blevet opdateret.">
        <div className="knapper mt-6">
          <button type="button" className="knap" onClick={() => location.reload()}>
            Prøv igen
          </button>
          <a className="knap" href="/">
            Til forsiden
          </a>
        </div>
      </Hoved>
    </main>
  )
}
