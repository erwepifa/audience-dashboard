// Seuls les modules utilisés sont importés, pour alléger la page.
import { BarChart, LineChart, PieChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([LineChart, PieChart, BarChart, GridComponent, TooltipComponent, CanvasRenderer])

export { echarts }
export type { EChartsType } from 'echarts/core'
