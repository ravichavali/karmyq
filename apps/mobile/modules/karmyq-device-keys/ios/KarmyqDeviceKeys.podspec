Pod::Spec.new do |s|
  s.name           = 'KarmyqDeviceKeys'
  s.version        = '1.0.0'
  s.summary        = 'Karmyq emergency radio device keys in the Secure Enclave'
  s.homepage       = 'https://karmyq.org'
  s.authors        = 'Karmyq'
  s.license        = { :type => 'Project' }
  s.platforms      = { :ios => '16.0' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
