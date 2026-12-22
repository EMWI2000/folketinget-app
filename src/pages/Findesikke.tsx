import { Link } from 'react-router-dom'
import { Hoved } from '../components/Hoved'

export default function Findesikke() {
  return (
    <>
      <Hoved titel="Siden findes ikke" fund="Adressen er forkert, eller siden er flyttet." />
      <section className="band sektion">
        <p>
          <Link to="/">Se alle institutioner</Link> eller <Link to="/folketinget/sager">søg i Folketingets sager</Link>.
        </p>
      </section>
    </>
  )
}
