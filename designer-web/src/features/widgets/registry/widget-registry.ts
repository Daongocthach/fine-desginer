import ButtonWidget from '../components/ButtonWidget'
import ChartWidget from '../components/ChartWidget'
import GaugeWidget from '../components/GaugeWidget'
import ImageWidget from '../components/ImageWidget'
import IndicatorWidget from '../components/IndicatorWidget'
import TextWidget from '../components/TextWidget'

export const widgetRegistry = {
  text: TextWidget,
  button: ButtonWidget,
  image: ImageWidget,
  gauge: GaugeWidget,
  chart: ChartWidget,
  indicator: IndicatorWidget,
}
