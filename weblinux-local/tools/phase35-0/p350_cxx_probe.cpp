#include <exception>
#include <iostream>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

int main() {
    std::vector<int> v = {10, 20, 30};
    int sum = 0;
    std::thread t([&]() {
        for (int x : v) sum += x;
    });
    t.join();

    bool caught = false;
    try {
        throw std::runtime_error("hwjs_cxx_ex_ok");
    } catch (const std::exception &e) {
        caught = (std::string(e.what()) == "hwjs_cxx_ex_ok");
    }

    std::cout << "P350_CXX_PROBE_OK sum=" << sum << " caught=" << (caught ? "true" : "false") << "\n";
    return (sum == 60 && caught) ? 0 : 1;
}
