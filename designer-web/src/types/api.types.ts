export interface ApiError {
  message: string
  statusCode?: number
}

export interface ApiListResponse<T> {
  data: T[]
  total?: number
}
