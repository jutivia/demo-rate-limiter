import http from "k6/http";
import { sleep } from "k6";


export const options = {
  scenarios: {
    steady_rate: {
      executor: 'constant-arrival-rate',
      rate: 15,          // 15 iterations
      timeUnit: '1s',    // per second
      duration: '10s',   // total duration of the test
      preAllocatedVUs: 20,
      maxVUs: 50,
    },
  },
};

export default function test () {
  // Make a GET request to the target URL
  const res = http.get('http://localhost:3000/api/resource');
  console.log(res.status, res.headers);
  sleep(0.1);
}
