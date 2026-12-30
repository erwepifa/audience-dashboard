const files = import.meta.glob<string>('../assets/covers/*.svg', { eager: true, import: 'default' })

const coverOf = (id: string) => files[`../assets/covers/${id}.svg`] ?? files['../assets/covers/default.svg']

/** Miniature décorative d'un article ; un identifiant inconnu reçoit une image neutre. */
export function Cover({ id }: { id: string }) {
  return <img className="thumb" src={coverOf(id)} alt="" width={49} height={32} />
}
