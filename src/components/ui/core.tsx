import type { ReactNode, ComponentProps } from 'react'

export function PageHeader({ title, context, action }: { title:string; context?:string; action?:ReactNode }) {
  return <header className="page-head"><div>{context && <div className="kicker">{context}</div>}<h1>{title}</h1></div>{action}</header>
}
export function Panel({ children, title }: {children:ReactNode; title?:string}) {
  return <section className="panel">{title && <h2>{title}</h2>}{children}</section>
}
export function StateMessage({children, error=false}:{children:ReactNode; error?:boolean}) {
  return <p className={error?'notice err':'empty-state'} role={error?'alert':'status'}>{children}</p>
}
export function Progress({label,value,max}:{label:string;value:number;max:number}) {
  return <label className="progress-label">{label}<progress value={value} max={max}/></label>
}
export function SearchField(props:ComponentProps<'input'> & {label:string}) {
  const {label,...input}=props
  return <label className="ds-field">{label}<input {...input} type="search"/></label>
}
export function Skeleton({label='Loading page'}:{label?:string}) {
  return <div role="status" className="ds-skeleton"><span className="sr">{label}</span><i/><i/><i/></div>
}
export function Tooltip({label,children}:{label:string;children:ReactNode}) {
  return <span className="ds-tooltip">{children}<span role="tooltip">{label}</span></span>
}
